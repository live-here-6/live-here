// 안내 최소 1.7초를 포함한 실제 화면 전환을 기다린다.
vi.setConfig({ testTimeout: 15000 });
configure({ asyncUtilTimeout: 6000 });
import { QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  configure,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router';
import App from '../../App.tsx';
import { ApiError } from '../../api/client.ts';
import * as evaluation from '../../api/evaluation.ts';
import {
  MOCK_HAS_CRITERIA_KEY,
  MOCK_TERMS_AGREED_KEY,
} from '../../api/mock.ts';
import { createQueryClient } from '../../api/queryClient.ts';
import { resetSessionForTest, setAccessToken } from '../../api/session.ts';
import type { CheckRequest } from './checkState.ts';

// 총평가 API를 몇 번 불렀는지 세고, 실패나 서버 응답을 흉내 낸다
const api = {
  calls: 0,
  fails: false,
  error: null as Error | null,
  change: null as
    ((result: evaluation.TotalEvaluation) => evaluation.TotalEvaluation) | null,
};
vi.mock('../../api/evaluation.ts', async (importActual) => {
  const actual = await importActual<typeof evaluation>();
  return {
    ...actual,
    evaluateHouse: async (check: CheckRequest) => {
      api.calls += 1;
      if (api.error) throw api.error;
      if (api.fails) throw new Error('연결 실패');
      const result = await actual.evaluateHouse(check);
      return api.change ? api.change(result) : result;
    },
    saveEvaluation: vi.fn(async () => ({})),
  };
});

function saveMockCriteria(amenities: string[]) {
  sessionStorage.setItem(MOCK_HAS_CRITERIA_KEY, '1');
  sessionStorage.setItem(
    'livehere:mock-criteria',
    JSON.stringify({
      workplace: {
        address: '서울특별시 강남구 강남대로 지하 396',
        buildingName: '강남역',
        bdMgtSn: '1168010100100000001000001',
      },
      buildingType: 'VILLA',
      amenities,
      preset: 'BALANCED',
      weights:
        amenities.length > 0
          ? { price: 40, commute: 35, amenity: 25 }
          : { price: 55, commute: 45, amenity: 0 },
    }),
  );
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });

// 휴대폰 뒤로 가기 버튼 대신 누른다. 뒤로 가기를 받을 준비(가드)가 끝난 뒤에 누른다
function PhoneBack() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(-1)}>
      휴대폰 뒤로 가기
    </button>
  );
}

async function phoneBack() {
  await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
  fireEvent.click(screen.getByRole('button', { name: '휴대폰 뒤로 가기' }));
  await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
}

// B1에서 위치, 보증금 1,000, 월세 61을 넣고 확인하기를 누른다.
// 빌라 전환율 4.6%라 월세로 치면 64.8만원, mock 보통 가격 60만원보다 8.1% 높아 가격 56점
async function submitHouse(keyword = '봉천', name = /관악 푸르지오/) {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={['/check']}>
        <App />
        <PhoneBack />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByRole('radio', { name: '빌라, 원룸 건물', checked: true });
  fireEvent.change(screen.getByPlaceholderText('주소나 건물명'), {
    target: { value: keyword },
  });
  fireEvent.click(await screen.findByRole('button', { name }));
  fireEvent.change(screen.getByLabelText('생각하는 보증금'), {
    target: { value: '1000' },
  });
  fireEvent.change(screen.getByLabelText('생각하는 월세'), {
    target: { value: '61' },
  });
  // 고른 주소를 좌표로 바꾼 뒤에 버튼이 켜진다
  fireEvent.click(
    await screen.findByRole('button', { name: '내 기준으로 확인하기' }),
  );
}

beforeEach(() => {
  sessionStorage.setItem(MOCK_TERMS_AGREED_KEY, '1');
  setAccessToken('test-token');
  Object.assign(api, { calls: 0, fails: false, error: null, change: null });
});

afterEach(() => {
  resetSessionForTest();
  sessionStorage.clear();
});

describe('B2 살펴보는 중 → B3 확인 결과', () => {
  it('입력 메모리 없이 결과 URL에 진입하면 소실 이유를 안내하고 다시 입력하게 한다', async () => {
    render(
      <QueryClientProvider client={createQueryClient()}>
        <MemoryRouter initialEntries={['/check/result']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole('status')).toHaveTextContent(
      '저장하지 않은 입력은 새로고침하면 사라져요',
    );
    expect(screen.getByPlaceholderText('주소나 건물명')).toHaveValue('');
    expect(api.calls).toBe(0);
  });

  it('공유 버튼은 화면 제목과 점수 요약을 복사한다 (공유 창이 없는 PC)', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    saveMockCriteria(['SUBWAY']);
    await submitHouse();
    fireEvent.click(
      await screen.findByRole(
        'button',
        { name: '결과 공유하기' },
        { timeout: 6000 },
      ),
    );
    // 보내기 전에 나갈 문구를 보여 준다. 금액 보이기는 기본으로 켜져 있다
    expect(screen.getByLabelText('보낼 문구')).toHaveTextContent(
      '월세 61만원 (보증금 1,000만원)',
    );
    fireEvent.click(screen.getByRole('switch', { name: '금액 보이기' }));
    expect(screen.getByLabelText('보낼 문구')).not.toHaveTextContent('보증금');
    fireEvent.click(screen.getByRole('switch', { name: '금액 보이기' }));
    fireEvent.click(button('복사하기'));
    expect(await screen.findByText(/결과를 복사했어요/)).toBeInTheDocument();
    const text = writeText.mock.calls[0]![0] as string;
    // 이름은 화면 제목과 같은 "동 건물 종류 면적". 행안부 건물명(가게 이름일 수 있음)은 쓰지 않는다
    expect(text).toMatch(/^\S+동 빌라 [\d.]+㎡ 확인해 봤어요\n\d+점, /);
    expect(text).not.toContain('푸르지오');
    expect(text).toContain('월세 61만원 (보증금 1,000만원)');
    expect(text).toContain('https://livehere.site/sample');
    // 동 이름까지만 넣고 지번이나 도로명 주소는 넣지 않는다
    expect(text).toMatch(/^봉천동 빌라/);
    expect(text).not.toMatch(/관악구|봉천로|\d+-\d+/);
  });

  it('새로고침하면 위치는 빼고 금액과 면적만 되살려 주소를 다시 고르게 한다 (#157 E-01)', async () => {
    saveMockCriteria(['SUBWAY']);
    await submitHouse();
    await screen.findByText(/^\d+점$/, {}, { timeout: 6000 });
    const kept = sessionStorage.getItem('livehere:check-draft')!;
    // 위치(주소, 좌표, 건물관리번호)는 저장하지 않는다 (#160)
    expect(kept).not.toMatch(/location|lat|lng|bdMgtSn|푸르지오|봉천/);
    expect(JSON.parse(kept)).toMatchObject({
      depositText: '1000',
      monthlyRentText: '61',
    });

    // 새로고침은 화면을 내리지 않고 페이지를 새로 연다. 테스트에서는 지운 뒤 되돌려 흉내 낸다
    cleanup();
    expect(sessionStorage.getItem('livehere:check-draft')).toBeNull();
    sessionStorage.setItem('livehere:check-draft', kept);
    const calls = api.calls;
    render(
      <QueryClientProvider client={createQueryClient()}>
        <MemoryRouter initialEntries={['/check/result']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole('status')).toHaveTextContent(
      '새로고침하면 집 위치는 사라져요. 금액과 면적은 그대로 두었으니 주소를 다시 선택해 주세요.',
    );
    expect(screen.getByPlaceholderText('주소나 건물명')).toHaveValue('');
    expect(screen.getByLabelText('생각하는 보증금')).toHaveValue('1000');
    expect(screen.getByLabelText('생각하는 월세')).toHaveValue('61');
    expect(api.calls).toBe(calls);
  });

  it('미저장 결과에서 사이트를 떠나도 브라우저 기본 경고를 띄우지 않는다', async () => {
    saveMockCriteria(['SUBWAY']);
    await submitHouse();
    await screen.findByText(/^\d+점$/, {}, { timeout: 6000 });
    const leave = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(leave);
    expect(leave.defaultPrevented).toBe(false);
  });

  it('세 항목을 확인하는 동안 B2를 보여 주고, 다 받으면 판정과 카드를 보여 준다', async () => {
    saveMockCriteria(['SUBWAY', 'MART', 'PARK']);
    await submitHouse();

    expect(
      screen.getByRole('heading', { name: '집 조건을 확인하고 있어요' }),
    ).toBeInTheDocument();
    expect(screen.getByText('강남역까지 대중교통 경로')).toBeInTheDocument();

    // 빠른 mock API가 끝나도 안내가 중간에 사라지지 않는다.
    await act(() => new Promise((resolve) => setTimeout(resolve, 1000)));
    expect(screen.getByText('우선순위 시설 찾기')).toBeInTheDocument();
    expect(screen.queryByText('71점')).not.toBeInTheDocument();

    // 공통 예시: 56 × 40% + 79 × 35% + 83 × 25% = 70.8 → 71점, 고민각
    expect(
      await screen.findByText('71점', {}, { timeout: 6000 }),
    ).toBeInTheDocument();
    expect(screen.getByText('고민각')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: '봉천동 빌라 24㎡' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('생활은 편리하지만 가격은 고민돼요'),
    ).toBeInTheDocument();

    const priceCard = screen.getByRole('article', { name: '가격' });
    expect(
      within(priceCard).getByText('주변보다 8% 높아요'),
    ).toBeInTheDocument();
    expect(priceCard).toHaveTextContent(
      '월세로 치면 64.8만원, 보통 가격 60만원 최근 1년, 반경 500m, 전용 19~29㎡ 빌라 14건',
    );
    expect(priceCard).toHaveTextContent('56점');
    expect(screen.getByRole('article', { name: '출퇴근' })).toHaveTextContent(
      '강남역까지 38분',
    );
    expect(
      screen.getByRole('article', { name: '생활 시설' }),
    ).toHaveTextContent('역과 마트가 가까워요');
  });

  // 전체 테스트를 함께 돌리면 화면 전환이 느려 기본 5초를 넘기도 한다
  it('‹를 누르면 값이 채워진 B1로 돌아간다', async () => {
    saveMockCriteria(['SUBWAY']);
    await submitHouse();
    await screen.findByText(/^\d+점$/, {}, { timeout: 5000 });

    fireEvent.click(button('입력 화면으로 돌아가기'));
    expect(
      await screen.findByPlaceholderText(
        '주소나 건물명',
        {},
        { timeout: 5000 },
      ),
    ).toHaveValue('관악 푸르지오');
    expect(screen.getByLabelText('생각하는 월세')).toHaveValue('61');

    // 결과로 새 페이지를 쌓지 않았으니 B1의 ‹는 결과로 되돌아가지 않는다
    fireEvent.click(button('뒤로 가기'));
    expect(screen.queryByText(/^\d+점$/)).not.toBeInTheDocument();
  }, 15_000);
});

describe('B3W 중요도 바꿔 보기', () => {
  it('프리셋을 고르면 점수가 바로 바뀌고, 적용하면 이 결과에만 반영된다', async () => {
    saveMockCriteria(['SUBWAY', 'MART', 'PARK']);
    await submitHouse();
    await screen.findByText('71점', {}, { timeout: 6000 });

    fireEvent.click(button('중요도 바꿔 보기 ›'));
    const sheet = screen.getByRole('dialog', { name: '중요도 바꿔 보기' });
    fireEvent.click(within(sheet).getByRole('tab', { name: '가성비' }));
    // 56 × 60% + 79 × 25% + 83 × 15% = 65.8 → 66점
    expect(within(sheet).getByText('66점')).toBeInTheDocument();

    fireEvent.click(
      within(sheet).getByRole('button', { name: '이 중요도로 보기' }),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('66점')).toBeInTheDocument();
    expect(
      screen.getByText('가격 60%, 출퇴근 25%, 생활 15%'),
    ).toBeInTheDocument();
  });

  it('중요도를 바꾸면 API를 다시 부르지 않고, 입력값을 바꿔 다시 확인할 때만 부른다', async () => {
    saveMockCriteria(['SUBWAY', 'MART', 'PARK']);
    await submitHouse();
    await screen.findByText('71점', {}, { timeout: 6000 });
    expect(api.calls).toBe(1);

    fireEvent.click(button('중요도 바꿔 보기 ›'));
    const sheet = screen.getByRole('dialog', { name: '중요도 바꿔 보기' });
    fireEvent.click(within(sheet).getByRole('tab', { name: '가성비' }));
    fireEvent.click(
      within(sheet).getByRole('button', { name: '이 중요도로 보기' }),
    );
    expect(screen.getByText('66점')).toBeInTheDocument();
    expect(api.calls).toBe(1);

    // 월세 61 → 55: 월세로 치면 58.8만원, 보통 가격보다 2% 낮아 가격 점수가 오른다
    fireEvent.click(button('입력 화면으로 돌아가기'));
    fireEvent.change(screen.getByLabelText('생각하는 월세'), {
      target: { value: '55' },
    });
    fireEvent.click(button('내 기준으로 확인하기'));
    expect(
      await screen.findByText('82점', {}, { timeout: 6000 }),
    ).toBeInTheDocument();
    expect(api.calls).toBe(2);
  });

  it('처음에는 서버가 준 총점과 판정을 쓰고, 중요도를 바꾸면 다시 계산한다', async () => {
    api.change = (result) => ({
      ...result,
      totalScore: 79.6,
      displayScore: 80,
      verdict: 'GOOD',
    });
    saveMockCriteria(['SUBWAY', 'MART', 'PARK']);
    await submitHouse();
    expect(
      await screen.findByText('80점', {}, { timeout: 6000 }),
    ).toBeInTheDocument();
    expect(screen.getByText('살각')).toBeInTheDocument();

    fireEvent.click(button('중요도 바꿔 보기 ›'));
    const sheet = screen.getByRole('dialog', { name: '중요도 바꿔 보기' });
    fireEvent.click(within(sheet).getByRole('tab', { name: '가성비' }));
    fireEvent.click(
      within(sheet).getByRole('button', { name: '이 중요도로 보기' }),
    );
    expect(screen.getByText('66점')).toBeInTheDocument();
  });

  it('합계가 100%가 아니면 적용할 수 없다', async () => {
    saveMockCriteria(['SUBWAY', 'MART', 'PARK']);
    await submitHouse();
    await screen.findByText('71점', {}, { timeout: 6000 });

    fireEvent.click(button('중요도 바꿔 보기 ›'));
    const sheet = screen.getByRole('dialog', { name: '중요도 바꿔 보기' });
    fireEvent.change(within(sheet).getByLabelText('가격'), {
      target: { value: '50' },
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      '합계 110%, 100%로 맞춰 주세요',
    );
    expect(button('이 중요도로 보기')).toBeDisabled();
  });
});

describe('S1 결과 저장', () => {
  const save = vi.mocked(evaluation.saveEvaluation);
  beforeEach(() => save.mockClear());

  it('주소로 고른 집은 행안부 주소와 조건, 적용한 중요도만 저장한다', async () => {
    saveMockCriteria(['SUBWAY', 'MART', 'PARK']);
    await submitHouse();
    await screen.findByText('71점', {}, { timeout: 6000 });

    // 결과에서 가성비로 바꿨으면 그 중요도와 프리셋을 저장한다
    fireEvent.click(button('중요도 바꿔 보기 ›'));
    const sheet = screen.getByRole('dialog', { name: '중요도 바꿔 보기' });
    fireEvent.click(within(sheet).getByRole('tab', { name: '가성비' }));
    fireEvent.click(
      within(sheet).getByRole('button', { name: '이 중요도로 보기' }),
    );

    fireEvent.click(button('결과 저장'));
    expect(await screen.findByRole('status')).toHaveTextContent(
      '저장했어요. 저장한 집에서 다시 볼 수 있어요.',
    );
    expect(button('저장됨')).toBeDisabled();
    expect(save).toHaveBeenCalledTimes(1);
    // 좌표, 점수, 판정은 보내지 않는다
    expect(save.mock.calls[0][0]).toEqual({
      address: '서울특별시 관악구 봉천로 123 (봉천동)',
      buildingName: '관악 푸르지오',
      bdMgtSn: '1162010100117140000000001',
      buildingType: 'VILLA',
      deposit: 1000,
      monthlyRent: 61,
      exclusiveArea: 24,
      appliedWeights: { price: 60, commute: 25, amenity: 15 },
      appliedPreset: 'VALUE',
    });

    // 저장한 뒤 중요도를 바꾸면 바꾼 중요도로 다시 저장할 수 있다
    fireEvent.click(button('중요도 바꿔 보기 ›'));
    const again = screen.getByRole('dialog', { name: '중요도 바꿔 보기' });
    fireEvent.click(within(again).getByRole('tab', { name: '출퇴근' }));
    fireEvent.click(
      within(again).getByRole('button', { name: '이 중요도로 보기' }),
    );
    fireEvent.click(await screen.findByRole('button', { name: '결과 저장' }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(save.mock.calls[1][0]).toMatchObject({ appliedPreset: 'COMMUTE' });
  });

  it('100개가 차면 확인 창을 띄우고, 이미 저장한 집이면 이미 저장한 집으로 알려 준다', async () => {
    saveMockCriteria(['SUBWAY']);
    await submitHouse();
    await screen.findByText(/^\d+점$/, {}, { timeout: 6000 });

    save.mockRejectedValueOnce(
      new ApiError(409, 'EVALUATION_LIMIT_EXCEEDED', '저장 개수 초과'),
    );
    fireEvent.click(button('결과 저장'));
    const full = await screen.findByRole('alertdialog', {
      name: '저장 공간이 다 찼어요',
    });
    fireEvent.click(within(full).getByRole('button', { name: '닫기' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(button('결과 저장')).toBeEnabled();

    save.mockRejectedValueOnce(
      new ApiError(409, 'EVALUATION_ALREADY_EXISTS', '중복'),
    );
    fireEvent.click(button('결과 저장'));
    expect(await screen.findByRole('status')).toHaveTextContent(
      '이미 저장한 집이에요.',
    );
    expect(button('이미 저장한 집')).toBeDisabled();
  });

  it.each([false, true])(
    '지도 여부 %s: 나가기를 확인하고 저장 후 홈으로 간다',
    async (fromMap) => {
      saveMockCriteria(['SUBWAY']);
      await submitHouse();
      await screen.findByText('확인 결과', {}, { timeout: 6000 });

      if (fromMap) {
        fireEvent.click(button('주변 거래 지도 보기'));
        expect(screen.getByText('주변 가격')).toBeInTheDocument();
        fireEvent.click(button('홈으로'));
        expect(screen.getByRole('alertdialog')).toBeInTheDocument();
        expect(screen.getByText('주변 가격')).toBeVisible();
        expect(screen.getByText('확인 결과')).not.toBeVisible();
        await phoneBack();
        expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
        expect(screen.getByText('주변 가격')).toBeVisible();
      }
      fireEvent.click(button('홈으로'));
      const dialog = screen.getByRole('alertdialog', {
        name: '결과를 저장할까요?',
      });
      expect(
        within(dialog).getByRole('button', { name: '그냥 나가기' }),
      ).toBeInTheDocument();

      fireEvent.click(
        within(dialog).getByRole('button', { name: '저장하고 나가기' }),
      );
      expect(
        await screen.findByRole(
          'link',
          { name: /마이페이지/ },
          { timeout: 6000 },
        ),
      ).toBeInTheDocument();
      expect(save).toHaveBeenCalledTimes(1);
      // 늦게 걷힌 휴대폰 뒤로 가기 가드가 홈에서 한 칸 뒤로 보내지 않는다
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(
        screen.getByRole('link', { name: /마이페이지/ }),
      ).toBeInTheDocument();
    },
  );

  it('저장하기 전 휴대폰 뒤로 가기는 D4로 묻고, 한 번 더 누르면 D4만 닫는다', async () => {
    saveMockCriteria(['SUBWAY']);
    await submitHouse();
    await screen.findByText('확인 결과', {}, { timeout: 6000 });

    await phoneBack();
    expect(
      screen.getByRole('alertdialog', {
        name: '결과를 저장할까요?',
      }),
    ).toBeInTheDocument();

    await phoneBack();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByText('확인 결과')).toBeInTheDocument();
  });

  it('시트가 열려 있으면 휴대폰 뒤로 가기는 시트만 닫는다', async () => {
    saveMockCriteria(['SUBWAY']);
    await submitHouse();
    await screen.findByText('확인 결과', {}, { timeout: 6000 });

    fireEvent.click(button('중요도 바꿔 보기 ›'));
    expect(
      screen.getByRole('dialog', { name: '중요도 바꿔 보기' }),
    ).toBeInTheDocument();
    await phoneBack();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByText('확인 결과')).toBeInTheDocument();
  });

  it('이미 저장했으면 홈 이동만 확인하고 다시 저장하지 않는다', async () => {
    saveMockCriteria(['SUBWAY']);
    await submitHouse();
    await screen.findByText('확인 결과', {}, { timeout: 6000 });
    await waitFor(() => expect(button('결과 저장')).toBeEnabled());
    fireEvent.click(button('결과 저장'));
    await screen.findByRole('button', { name: '저장됨' });

    fireEvent.click(button('홈으로'));
    expect(
      screen.getByRole('alertdialog', { name: '홈으로 이동할까요?' }),
    ).toBeInTheDocument();
    fireEvent.click(button('이동'));
    expect(
      await screen.findByRole('link', { name: '마이페이지' }),
    ).toBeInTheDocument();
  });

  it('E2 자료 부족 화면에서도 저장할 수 있다', async () => {
    saveMockCriteria(['SUBWAY']);
    await submitHouse('신림', /신림로 59/);
    await screen.findByRole(
      'heading',
      { name: /가격을 판단할 만큼의 자료가/ },
      { timeout: 6000 },
    );
    fireEvent.click(button('결과 저장'));
    expect(await screen.findByRole('status')).toHaveTextContent('저장했어요.');
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ bdMgtSn: '1162010200114200003000001' }),
    );
  });
});

describe('점수 안내 (B3I1부터 B3I4)', () => {
  it('가격 ⓘ는 이 집의 값으로 설명한다', async () => {
    saveMockCriteria(['SUBWAY', 'MART', 'PARK']);
    await submitHouse();
    await screen.findByText('71점', {}, { timeout: 6000 });

    fireEvent.click(button('가격 점수 안내'));
    const sheet = screen.getByRole('dialog', {
      name: '가격 점수는 이렇게 매겨요',
    });
    expect(sheet).toHaveTextContent(
      '월세로 치면 64.8만원이에요. 주변 보통 가격 60만원보다 8% 높아서 56점이에요.',
    );
    expect(sheet).toHaveTextContent(
      '비교한 집: 반경 500m, 같은 빌라, 전용 19~29㎡, 최근 1년 실거래 14건',
    );
    fireEvent.click(within(sheet).getByRole('button', { name: '닫기' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('판정 안내는 계산식과 이 집 판정을 보여 준다', async () => {
    saveMockCriteria(['SUBWAY', 'MART', 'PARK']);
    await submitHouse();
    await screen.findByText('71점', {}, { timeout: 6000 });

    fireEvent.click(button('판정 안내'));
    const sheet = screen.getByRole('dialog', { name: '판정은 이렇게 정해요' });
    expect(sheet).toHaveTextContent(
      '가격 56 × 40% + 출퇴근 79 × 35% + 생활 83 × 25% = 71점',
    );
    expect(within(sheet).getByText('이 집')).toBeInTheDocument();
  });

  it('생활 시설 안내는 시설마다 걸어서 몇 분, 점수, 반영 비율', async () => {
    saveMockCriteria(['SUBWAY', 'MART', 'PARK']);
    await submitHouse();
    await screen.findByText('71점', {}, { timeout: 6000 });

    fireEvent.click(button('생활 시설 점수 안내'));
    const sheet = screen.getByRole('dialog', {
      name: '생활 시설 점수는 이렇게 매겨요',
    });
    const rows = within(sheet).getAllByRole('row');
    expect(rows[1]).toHaveTextContent('1지하철역4분9650%');
    expect(rows[3]).toHaveTextContent('3공원13분5220%');
    expect(sheet).toHaveTextContent(
      '세 점수를 반영 비율대로 합쳐서 83점이에요.',
    );
    expect(sheet).toHaveTextContent('그래서 이 집은 2 / 3 충족이에요.');
    // 기준 눈금에는 이름 대신 위 표와 같은 순위 번호 점을 찍는다
    expect(
      within(sheet).getByRole('img', { name: '1순위 지하철역' }),
    ).toHaveTextContent('1');
    expect(
      within(sheet).getByRole('img', { name: '3순위 공원' }),
    ).toHaveTextContent('3');
  });
});

describe('결과 상태별 화면', () => {
  it('B3N: 시설을 고르지 않았으면 가격과 출퇴근으로만 계산한다', async () => {
    saveMockCriteria([]);
    await submitHouse();
    // (56 × 55 + 79 × 45) ÷ 100 = 66.35 → 66점
    await screen.findByText('66점', {}, { timeout: 6000 });
    expect(
      screen.getByText(
        '생활 시설을 고르지 않아 가격 55%, 출퇴근 45%로 계산했어요',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText('생활 시설은 고르지 않았어요.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('article', { name: '생활 시설' }),
    ).not.toBeInTheDocument();
  });

  it('생활 시설을 찾지 못하면(카카오 조회 제한) 생활 시설을 빼고 계산한다', async () => {
    // 서버는 네 값을 모두 null로 주고, 가격 56과 출퇴근 79만으로 다시 나눈다
    api.change = (result) => ({
      ...result,
      totalScore: 66.73,
      displayScore: 67,
      verdict: 'MAYBE',
      amenity: {
        amenityScore: null,
        satisfiedCount: null,
        totalCount: null,
        items: null,
      },
    });
    saveMockCriteria(['SUBWAY', 'MART', 'PARK']);
    await submitHouse();
    expect(
      await screen.findByText('67점', {}, { timeout: 6000 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('article', { name: '생활 시설' }),
    ).toHaveTextContent('생활 시설 정보를 찾지 못했어요');
    expect(
      screen.getByText(
        '생활 시설 정보를 찾지 못해 가격 53%, 출퇴근 47%로 계산했어요',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '생활 시설 점수 안내' }),
    ).not.toBeInTheDocument();
  });

  it('B3R: 1km로 넓혔으면 알려 준다', async () => {
    saveMockCriteria(['SUBWAY']);
    await submitHouse('역삼', /역삼 오피스텔/);
    const card = await screen.findByRole(
      'article',
      { name: '가격' },
      { timeout: 6000 },
    );
    expect(card).toHaveTextContent('1km로 넓힘');
    expect(card).toHaveTextContent(
      '500m 안 거래가 적어 1km까지 넓혀 9건과 비교',
    );
  });

  it('E2: 거래가 5건보다 적으면 가격을 빼고 남은 항목으로 판정한다', async () => {
    saveMockCriteria(['SUBWAY', 'MART', 'PARK']);
    await submitHouse('신림', /신림로 59/);
    // API 명세 예시: (79 × 35 + 83 × 25) ÷ 60 = 80.67 → 81점, 살각
    expect(
      await screen.findByRole(
        'heading',
        { name: /가격을 판단할 만큼의 자료가/ },
        { timeout: 6000 },
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('81점')).toBeInTheDocument();
    expect(screen.getByText('살각')).toBeInTheDocument();
    expect(
      screen.getByText('반경 1km 3건 (최소 5건 필요)'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        '출퇴근과 생활 시설만으로 계산했어요. 중요도는 출퇴근 58%, 생활 42%로 다시 맞췄어요.',
      ),
    ).toBeInTheDocument();
    // 판정 ⓘ는 가격을 뺀 계산식을 보여 준다
    fireEvent.click(button('판정 안내'));
    expect(
      screen.getByRole('dialog', { name: '판정은 이렇게 정해요' }),
    ).toHaveTextContent('= 81점');
  });

  it('E3: 받아 오지 못하면 점수를 만들지 않고 다시 시도할 수 있다', async () => {
    api.fails = true;
    saveMockCriteria(['SUBWAY']);
    await submitHouse();
    expect(
      await screen.findByText(
        /^집 평가 정보를 받아 오지 못했어요\./,
        {},
        { timeout: 4000 },
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/^\d+점$/)).not.toBeInTheDocument();

    api.fails = false;
    fireEvent.click(button('다시 시도'));
    expect(
      await screen.findByText(/^\d+점$/, {}, { timeout: 6000 }),
    ).toBeInTheDocument();
  });

  it('하루 확인 횟수를 다 쓰면 다시 시도 없이 내일 하라고 안내한다', async () => {
    api.error = new ApiError(429, 'DAILY_CHECK_LIMIT_EXCEEDED', '');
    saveMockCriteria(['SUBWAY']);
    await submitHouse();
    expect(
      await screen.findByRole(
        'heading',
        { name: '오늘은 확인 횟수를 다 썼어요' },
        { timeout: 4000 },
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '다시 시도' }),
    ).not.toBeInTheDocument();
    expect(button('홈으로')).toBeInTheDocument();
    // 429는 자동으로 다시 부르지 않는다
    expect(api.calls).toBe(1);
  });

  it('1분 한도를 넘으면 잠시 뒤 다시 시도할 수 있다', async () => {
    api.error = new ApiError(429, 'TOO_MANY_REQUESTS', '');
    saveMockCriteria(['SUBWAY']);
    await submitHouse();
    expect(
      await screen.findByText(
        /1분 뒤에 다시 시도해 주세요\./,
        {},
        { timeout: 4000 },
      ),
    ).toBeInTheDocument();

    api.error = null;
    fireEvent.click(button('다시 시도'));
    expect(
      await screen.findByText(/^\d+점$/, {}, { timeout: 6000 }),
    ).toBeInTheDocument();
  });
});
