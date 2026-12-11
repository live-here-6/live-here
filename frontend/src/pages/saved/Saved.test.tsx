// 안내 시간은 useAnalysisGuide.test.tsx에서 검증하고, 이 테스트는 화면 기능에 집중한다.
vi.mock('../check/useAnalysisGuide.ts', () => ({
  useAnalysisGuide: () => false,
}));
import { QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { BrowserRouter, MemoryRouter, useNavigate } from 'react-router';
import App from '../../App.tsx';
import { savedDate } from '../../utils/saved.ts';
import { ApiError } from '../../api/client.ts';
import * as evaluation from '../../api/evaluation.ts';
import { createQueryClient } from '../../api/queryClient.ts';
import { resetSessionForTest, setAccessToken } from '../../api/session.ts';

// 재평가 실패와 늦은 삭제를 흉내 낸다. 나머지는 mock API를 그대로 쓴다
const fail = { reevaluate: null as ApiError | null };
const gate: { remove: Promise<void> | null } = { remove: null };
vi.mock('../../api/evaluation.ts', async (importActual) => {
  const actual = await importActual<typeof evaluation>();
  return {
    ...actual,
    reevaluateSaved: (id: string) =>
      fail.reevaluate
        ? Promise.reject(fail.reevaluate)
        : actual.reevaluateSaved(id),
    deleteSavedEvaluations: async (ids: string[]) => {
      await gate.remove;
      return actual.deleteSavedEvaluations(ids);
    },
  };
});

const BONGCHEON = {
  address: '서울특별시 관악구 봉천로 123 (봉천동)',
  buildingName: '관악 푸르지오',
  bdMgtSn: '1162010100117140000000001',
  buildingType: 'VILLA',
  deposit: 1000,
  monthlyRent: 61,
  exclusiveArea: 24,
  appliedWeights: { price: 40, commute: 35, amenity: 25 },
  appliedPreset: 'BALANCED',
} satisfies evaluation.SaveEvaluationRequest;

function saveMockCriteria() {
  sessionStorage.setItem(
    'livehere:mock-criteria',
    JSON.stringify({
      workplace: {
        address: '서울특별시 강남구 강남대로 지하 396',
        buildingName: '강남역',
        bdMgtSn: '1168010100100000001000001',
      },
      buildingType: 'VILLA',
      amenities: ['SUBWAY', 'MART', 'PARK'],
      preset: 'BALANCED',
      weights: BONGCHEON.appliedWeights,
    }),
  );
}

// 보증금만 바꿔 서로 다른 집으로 저장한다
async function seed(count: number) {
  await Promise.all(
    Array.from({ length: count }, (_, index) =>
      evaluation.saveEvaluation({ ...BONGCHEON, deposit: 1000 + index }),
    ),
  );
}

// 휴대폰 뒤로 가기 버튼 대신 누른다
function PhoneBack() {
  const navigate = useNavigate();
  return (
    <>
      <button type="button" onClick={() => navigate(-1)}>
        휴대폰 뒤로 가기
      </button>
      <button
        type="button"
        onClick={async () => {
          const { items } = await evaluation.getSavedEvaluations(0);
          navigate(`/saved/${items[0].id}`);
        }}
      >
        저장한 집 열기
      </button>
    </>
  );
}

function renderAt(path: string) {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <App />
        <PhoneBack />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });

beforeEach(() => {
  setAccessToken('test-token');
  saveMockCriteria();
  fail.reevaluate = null;
  gate.remove = null;
});

afterEach(async () => {
  gate.remove = null;
  for (;;) {
    const { items } = await evaluation.getSavedEvaluations(0);
    if (items.length === 0) break;
    await evaluation.deleteSavedEvaluations(items.map((item) => item.id));
  }
  resetSessionForTest();
  sessionStorage.clear();
});

describe('H2 저장한 집', () => {
  it('별명 편집은 삭제 선택과 분리되며 별명만 지워도 집은 남는다', async () => {
    await seed(2);
    renderAt('/saved');
    fireEvent.click(await screen.findByRole('button', { name: '편집' }));
    fireEvent.click(screen.getAllByRole('button', { name: '별명 추가' })[0]);
    const dialog = screen.getByRole('dialog', { name: '집 별명' });
    fireEvent.change(within(dialog).getByRole('textbox'), {
      target: { value: '  햇살집  ' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: '저장' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(screen.getByText('햇살집')).toBeVisible();
    expect(button('선택한 집 0개 삭제')).toBeDisabled();
    const { items } = await evaluation.getSavedEvaluations(0);
    expect(items.filter((item) => item.nickname === '햇살집')).toHaveLength(1);
    const id = items.find((item) => item.nickname === '햇살집')!.id;
    expect((await evaluation.getSavedEvaluation(id)).nickname).toBe('햇살집');
    fireEvent.click(button('별명 수정'));
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: '별명만 지우기',
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(screen.queryByText('햇살집')).not.toBeInTheDocument();
    expect((await evaluation.getSavedEvaluations(0)).items).toHaveLength(2);
  });

  it('별명 입력을 취소하면 저장하지 않는다', async () => {
    await seed(1);
    renderAt('/saved');
    fireEvent.click(await screen.findByRole('button', { name: '편집' }));
    fireEvent.click(button('별명 추가'));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByRole('textbox'), {
      target: { value: '취소할 별명' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: '취소' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      (await evaluation.getSavedEvaluations(0)).items[0].nickname,
    ).toBeFalsy();
  });
  it('저장한 집이 없으면 집 확인하기로 안내한다 (H2E)', async () => {
    renderAt('/saved');
    expect(
      await screen.findByRole('heading', { name: '아직 저장한 집이 없어요' }),
    ).toBeInTheDocument();
    expect(button('집 확인하기')).toBeInTheDocument();
  });

  it('점수 없이 조건만 보여 주고, 100개까지 한 번에 보여 준다', async () => {
    await seed(12);
    renderAt('/saved');
    expect(await screen.findByText('12 / 100')).toBeInTheDocument();
    expect(
      screen.getAllByRole('link', { name: /봉천동 빌라 24㎡/ }),
    ).toHaveLength(12);
    expect(
      screen.getByText(
        `보증금 1,000 / 월세 61 / ${savedDate(new Date().toISOString())}`,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/\d+점/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /더 보기/ })).toBeNull();
  });

  it('같은 집을 중요도만 바꿔 저장하면 한 묶음으로 보여 준다', async () => {
    await evaluation.saveEvaluation(BONGCHEON);
    await evaluation.saveEvaluation({ ...BONGCHEON, deposit: 2000 });
    await evaluation.saveEvaluation({
      ...BONGCHEON,
      appliedWeights: { price: 25, commute: 60, amenity: 15 },
      appliedPreset: 'COMMUTE',
    });
    renderAt('/saved');
    expect(await screen.findByText('3 / 100')).toBeInTheDocument();

    // 묶음은 접혀 있다가 누르면 펼쳐진다
    const toggle = screen.getByRole('button', { name: /같은 집 2개/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const rows = screen.getAllByRole('link');
    // 묶음은 가장 최근 저장 자리(맨 위)에 오고, 안은 저장한 순서
    expect(rows[0]).toHaveTextContent('균형형가격 40%, 출퇴근 35%, 생활 25%');
    expect(rows[1]).toHaveTextContent('출퇴근형가격 25%, 출퇴근 60%, 생활 15%');
    expect(rows[2]).toHaveTextContent('보증금 2,000 / 월세 61');
    const { items } = await evaluation.getSavedEvaluations(0);
    expect(rows[1]).toHaveAttribute('href', `/saved/${items[0].id}`);
    expect(rows[0]).toHaveAttribute('href', `/saved/${items[2].id}`);

    // 편집에서는 기록마다 한 줄이고 프리셋 이름을 단다
    fireEvent.click(button('편집'));
    expect(screen.getByText('균형형')).toBeInTheDocument();
    expect(screen.getByText('출퇴근형')).toBeInTheDocument();
    // 기록 3개 + 위쪽 "전체" 체크박스
    expect(screen.getAllByRole('checkbox')).toHaveLength(4);

    // 별명은 집 단위: 묶음에 버튼 하나, 바꾸면 그 집 기록 전부에 들어간다
    expect(screen.getAllByRole('button', { name: '별명 추가' })).toHaveLength(
      2,
    );
    fireEvent.click(screen.getAllByRole('button', { name: '별명 추가' })[0]);
    const dialog = screen.getByRole('dialog', { name: '집 별명' });
    fireEvent.change(within(dialog).getByRole('textbox'), {
      target: { value: '역 앞 집' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: '저장' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    const after = (await evaluation.getSavedEvaluations(0)).items;
    expect(after.filter((item) => item.nickname === '역 앞 집')).toHaveLength(
      2,
    );
    expect(
      after.find((item) => item.house.deposit === 2000)!.nickname,
    ).toBeFalsy();
  });

  it('묶음 별명은 한 번에 바꾸고, 실패하면 어느 기록도 바꾸지 않는다', async () => {
    await evaluation.saveEvaluation(BONGCHEON);
    await evaluation.saveEvaluation({
      ...BONGCHEON,
      appliedWeights: { price: 25, commute: 60, amenity: 15 },
      appliedPreset: 'COMMUTE',
    });
    renderAt('/saved');
    expect(await screen.findByText('2 / 100')).toBeInTheDocument();
    fireEvent.click(button('편집'));
    fireEvent.click(screen.getByRole('button', { name: '별명 추가' }));
    const dialog = screen.getByRole('dialog', { name: '집 별명' });
    fireEvent.change(within(dialog).getByRole('textbox'), {
      target: { value: '역 앞 집' },
    });

    // 시트를 연 사이 다른 기기에서 한 기록을 지웠다
    const before = (await evaluation.getSavedEvaluations(0)).items;
    await evaluation.deleteSavedEvaluations([before[0].id]);
    fireEvent.click(within(dialog).getByRole('button', { name: '저장' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      '저장하지 못했어요',
    );
    // 다시 시도할 수 있고, 남은 기록의 별명은 그대로
    expect(within(dialog).getByRole('button', { name: '저장' })).toBeEnabled();
    expect(within(dialog).getByRole('button', { name: '취소' })).toBeEnabled();
    const after = (await evaluation.getSavedEvaluations(0)).items;
    expect(after).toHaveLength(1);
    expect(after[0].nickname).toBeFalsy();
  });

  it('편집에서 고른 기록만 지운다 (H2S)', async () => {
    await seed(3);
    renderAt('/saved');
    fireEvent.click(await screen.findByRole('button', { name: '편집' }));
    expect(button('선택한 집 0개 삭제')).toBeDisabled();

    const boxes = screen.getAllByRole('checkbox');
    fireEvent.click(boxes[0]!);
    fireEvent.click(boxes[2]!);
    fireEvent.click(button('선택한 집 2개 삭제'));

    // 되돌릴 수 없어 한 번 더 묻는다. 취소하면 그대로
    const dialog = screen.getByRole('alertdialog', {
      name: '2개 기록을 지울까요?',
    });
    // 키보드 포커스는 취소로 옮기고, 뒤 화면(고른 항목)은 건드리지 못한다
    expect(within(dialog).getByRole('button', { name: '취소' })).toHaveFocus();
    expect(boxes[0]!.closest('[inert]')).not.toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: '취소' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(boxes[0]!.closest('[inert]')).toBeNull();
    fireEvent.click(button('선택한 집 2개 삭제'));
    const confirm = screen.getByRole('alertdialog');
    fireEvent.click(within(confirm).getByRole('button', { name: '지우기' }));
    // 지우는 중에는 취소해도 멈추지 않으니 누를 수 없다
    await waitFor(() =>
      expect(
        within(confirm).getByRole('button', { name: '취소' }),
      ).toBeDisabled(),
    );

    expect(await screen.findByText('1 / 100')).toBeInTheDocument();
    expect(
      screen.getByText(
        `보증금 1,001 / 월세 61 / ${savedDate(new Date().toISOString())}`,
      ),
    ).toBeInTheDocument();
  });
});

describe('H3 저장한 집 상세', () => {
  it.each([
    [9999, '9,999만 / 61만'],
    [10000, '1억 / 61만'],
    [10001, '1억 1만 / 61만'],
    [15000, '1억 5,000만 / 61만'],
    [20000, '2억 / 61만'],
  ])(
    '보증금 %i만원의 상세 표기에 단위가 중복되지 않는다',
    async (deposit, text) => {
      await evaluation.saveEvaluation({ ...BONGCHEON, deposit });
      const { items } = await evaluation.getSavedEvaluations(0);
      renderAt(`/saved/${items[0].id}`);
      expect(await screen.findByText(text)).toBeInTheDocument();
    },
  );
  async function openDetail() {
    await seed(1);
    renderAt('/saved');
    fireEvent.click(
      await screen.findByRole('link', { name: /봉천동 빌라 24㎡/ }),
    );
    await screen.findByRole('heading', { name: '봉천동 빌라 24㎡' });
  }

  it('저장한 조건을 먼저 보여 주고, 다시 확인하면 점수를 받는다', async () => {
    await openDetail();
    const inputs = screen.getByRole('region', { name: '저장한 조건' });
    expect(within(inputs).getByText('강남역')).toBeInTheDocument();
    expect(
      within(inputs).getByText('가격 40%, 출퇴근 35%, 생활 25%'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/\d+점$/)).not.toBeInTheDocument();

    fireEvent.click(button('현재 시세로 다시 확인하기'));
    // 공통 예시: 56 × 40% + 79 × 35% + 83 × 25% = 70.8 → 71점, 고민각
    expect(
      await screen.findByText('71점', {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(screen.getByText('고민각')).toBeInTheDocument();
    expect(screen.getByText('강남역까지 38분')).toBeInTheDocument();
  });

  it('다시 확인한 결과도 확인 결과처럼 판정과 항목마다 점수 안내(i)를 연다', async () => {
    await openDetail();
    fireEvent.click(button('현재 시세로 다시 확인하기'));
    await screen.findByText('71점', {}, { timeout: 3000 });

    const sheets: [string, string][] = [
      ['판정 안내', '판정은 이렇게 정해요'],
      ['가격 점수 안내', '가격 점수는 이렇게 매겨요'],
      ['출퇴근 점수 안내', '출퇴근 점수는 이렇게 매겨요'],
      ['생활 시설 점수 안내', '생활 시설 점수는 이렇게 매겨요'],
    ];
    for (const [label, title] of sheets) {
      fireEvent.click(button(label));
      const sheet = await screen.findByRole('dialog', { name: title });
      fireEvent.click(within(sheet).getByRole('button', { name: '닫기' }));
      await waitFor(() =>
        expect(
          screen.queryByRole('dialog', { name: title }),
        ).not.toBeInTheDocument(),
      );
    }
  });

  it('다시 확인한 뒤 중요도를 바꿔 보면 API 없이 다시 계산하고, 주변 거래 지도를 열 수 있다', async () => {
    await openDetail();
    fireEvent.click(button('현재 시세로 다시 확인하기'));
    await screen.findByText('71점', {}, { timeout: 3000 });

    fireEvent.click(button('중요도 바꿔 보기 ›'));
    const sheet = screen.getByRole('dialog', { name: '중요도 바꿔 보기' });
    fireEvent.click(within(sheet).getByRole('tab', { name: '가성비' }));
    fireEvent.click(
      within(sheet).getByRole('button', { name: '이 중요도로 보기' }),
    );
    // 56 × 60% + 79 × 25% + 83 × 15% = 65.8 → 66점
    expect(screen.getByText('66점')).toBeInTheDocument();
    expect(
      screen.getByText('가격 60%, 출퇴근 25%, 생활 15%'),
    ).toBeInTheDocument();

    // 고민각이라 B3처럼 더 나은 동네가 주 버튼이고 주변 거래 지도는 옆 보조 버튼이다
    expect(button('더 나은 동네 보기')).toBeInTheDocument();
    fireEvent.click(button('주변 거래 지도'));
    expect(
      await screen.findByRole('button', { name: '저장한 집으로 돌아가기' }),
    ).toBeInTheDocument();
  });

  it('다시 확인한 결과는 휴대폰 뒤로 가기로 닫히고 상세 맨 위에 남는다. 한 번 더 가면 목록', async () => {
    await openDetail();
    fireEvent.click(button('현재 시세로 다시 확인하기'));
    await screen.findByText('71점', {}, { timeout: 3000 });

    // 주변 거래 지도에서 뒤로 가면 다시 확인한 결과로 돌아온다
    fireEvent.click(button('주변 거래 지도'));
    fireEvent.click(
      await screen.findByRole('button', { name: '저장한 집으로 돌아가기' }),
    );
    expect(await screen.findByText('71점')).toBeInTheDocument();

    await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
    fireEvent.click(button('휴대폰 뒤로 가기'));
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
    expect(screen.queryByText('71점')).not.toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: '저장한 조건' }),
    ).toBeInTheDocument();
    expect(button('현재 시세로 다시 확인하기')).toBeInTheDocument();

    fireEvent.click(button('휴대폰 뒤로 가기'));
    expect(
      await screen.findByRole('link', { name: /봉천동 빌라 24㎡/ }),
    ).toBeInTheDocument();
  });

  it('고민각이면 더 나은 동네를 저장한 집과 바꾼 중요도로 열고, 뒤로 오면 다시 확인한 결과가 그대로다', async () => {
    await openDetail();
    fireEvent.click(button('현재 시세로 다시 확인하기'));
    await screen.findByText('71점', {}, { timeout: 3000 });
    fireEvent.click(button('중요도 바꿔 보기 ›'));
    const sheet = screen.getByRole('dialog', { name: '중요도 바꿔 보기' });
    fireEvent.click(within(sheet).getByRole('tab', { name: '가성비' }));
    fireEvent.click(
      within(sheet).getByRole('button', { name: '이 중요도로 보기' }),
    );
    expect(screen.getByText('66점')).toBeInTheDocument();
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)));

    fireEvent.click(button('더 나은 동네 보기'));
    expect(
      await screen.findByText('주변 동네를 비교하고 있어요'),
    ).toBeInTheDocument();
    await waitFor(
      () =>
        expect(
          screen.queryByText('주변 동네를 비교하고 있어요'),
        ).not.toBeInTheDocument(),
      { timeout: 5000 },
    );
    expect(
      screen.queryByRole('region', { name: '저장한 조건' }),
    ).not.toBeInTheDocument();

    fireEvent.click(button('확인 결과로 돌아가기'));
    // 확인 횟수를 또 쓰지 않고 바꾼 중요도 그대로 펼쳐 둔다
    expect(await screen.findByText('66점')).toBeInTheDocument();
    expect(button('더 나은 동네 보기')).toBeInTheDocument();
  });

  it('저장한 집에서 연 더 나은 동네의 홈 확인창은 입력이 사라진다고 하지 않는다', async () => {
    await openDetail();
    fireEvent.click(button('현재 시세로 다시 확인하기'));
    await screen.findByText('71점', {}, { timeout: 3000 });
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
    fireEvent.click(button('더 나은 동네 보기'));
    await screen.findByText('주변 동네를 비교하고 있어요');
    fireEvent.click(
      await screen.findByRole('button', { name: '홈으로' }, { timeout: 5000 }),
    );
    expect(
      screen.getByRole('alertdialog', { name: '홈으로 이동할까요?' }),
    ).toBeInTheDocument();
    // 저장한 집으로 채운 입력은 사용자가 넣은 것이 아니다
    expect(
      screen.queryByText('입력한 내용은 사라져요.'),
    ).not.toBeInTheDocument();
  });

  it('더 나은 동네에서 뒤로 가지 않고 다른 길로 상세를 새로 열면 예전 결과를 펼치지 않는다', async () => {
    await openDetail();
    fireEvent.click(button('현재 시세로 다시 확인하기'));
    await screen.findByText('71점', {}, { timeout: 3000 });
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
    fireEvent.click(button('더 나은 동네 보기'));
    await screen.findByText('주변 동네를 비교하고 있어요');

    // 목록에서 다시 누른 것처럼 상세를 새로 쌓는다
    fireEvent.click(button('저장한 집 열기'));
    expect(
      await screen.findByRole('region', { name: '저장한 조건' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('71점')).not.toBeInTheDocument();
  });

  it('더 나은 동네에서 다른 집을 저장하고 보기를 누르면 상세 위에 목록을 쌓아, 뒤로 가기가 빈 입력을 거치지 않는다', async () => {
    await seed(1);
    const { items } = await evaluation.getSavedEvaluations(0);
    const detail = `/saved/${items[0].id}`;
    // 나가기와 보기는 방문 기록 칸 번호로 판단하므로 BrowserRouter로 홈 → 저장한 집 → 상세 기록을 만든다
    window.history.replaceState({ usr: null, key: 'home', idx: 0 }, '', '/');
    window.history.pushState({ usr: null, key: 'list', idx: 1 }, '', '/saved');
    window.history.pushState({ usr: null, key: 'detail', idx: 2 }, '', detail);
    render(
      <QueryClientProvider client={createQueryClient()}>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </QueryClientProvider>,
    );
    fireEvent.click(
      await screen.findByRole('button', { name: '현재 시세로 다시 확인하기' }),
    );
    await screen.findByText('71점', {}, { timeout: 3000 });
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
    fireEvent.click(button('더 나은 동네 보기'));
    fireEvent.click(
      await screen.findByRole(
        'button',
        { name: '다른 집 확인하기' },
        { timeout: 5000 },
      ),
    );
    // 금액을 바꿔 다른 집으로 확인하고 저장한다
    const rent = await screen.findByLabelText(/월세/);
    fireEvent.change(rent, { target: { value: '55' } });
    fireEvent.click(button('내 기준으로 확인하기'));
    fireEvent.click(
      await screen.findByRole(
        'button',
        { name: '결과 저장' },
        { timeout: 5000 },
      ),
    );
    fireEvent.click(await screen.findByRole('link', { name: '보기' }));
    await waitFor(() => expect(window.location.pathname).toBe('/saved'), {
      timeout: 3000,
    });
    await new Promise((r) => setTimeout(r, 50));
    // 상세(2) 위에 목록(3). 그 사이 B1, 결과 기록은 남지 않는다
    expect(window.history.state.idx).toBe(3);
    await act(async () => {
      window.history.back();
      await new Promise((r) => setTimeout(r, 100));
    });
    expect(window.location.pathname).toBe(detail);
    // 떠나는 길에 지나간 상세에 예전 다시 확인 결과를 펼치지 않는다
    expect(
      await screen.findByRole('button', { name: '현재 시세로 다시 확인하기' }),
    ).toBeInTheDocument();
  }, 20_000);

  it('다시 확인한 결과에서 ‹를 누르면 결과만 닫고, 한 번 더 누르면 목록으로 간다', async () => {
    await openDetail();
    fireEvent.click(button('현재 시세로 다시 확인하기'));
    await screen.findByText('71점', {}, { timeout: 3000 });
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)));

    fireEvent.click(button('뒤로 가기'));
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
    expect(screen.queryByText('71점')).not.toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: '저장한 조건' }),
    ).toBeInTheDocument();

    fireEvent.click(button('뒤로 가기'));
    expect(
      await screen.findByRole('link', { name: /봉천동 빌라 24㎡/ }),
    ).toBeInTheDocument();
  });

  it('나의 기준이 저장할 때와 같으면 "현재 기준으로 보기"를 보여 주지 않는다', async () => {
    await openDetail();
    expect(
      screen.queryByText(/저장한 뒤 나의 기준이 바뀌었어요./),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '현재 기준으로 보기' }),
    ).not.toBeInTheDocument();
  });

  it('나의 기준을 바꿨으면 같은 집을 지금 기준으로 바로 확인하고, ‹로 채운 입력에 돌아온다', async () => {
    await seed(1);
    // 저장한 뒤 마이페이지에서 출퇴근형으로 바꿨다
    const criteria = JSON.parse(
      sessionStorage.getItem('livehere:mock-criteria')!,
    );
    sessionStorage.setItem(
      'livehere:mock-criteria',
      JSON.stringify({
        ...criteria,
        preset: 'COMMUTE',
        weights: { price: 25, commute: 50, amenity: 25 },
      }),
    );
    renderAt('/saved');
    fireEvent.click(
      await screen.findByRole('link', { name: /봉천동 빌라 24㎡/ }),
    );
    expect(
      await screen.findByText(/저장한 뒤 나의 기준이 바뀌었어요./),
    ).toBeInTheDocument();
    // 기준이 다르면 "현재 시세로 다시 확인하기" 대신 두 기준 버튼이 나란히 보인다
    expect(button('예전 기준으로 보기')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '현재 시세로 다시 확인하기' }),
    ).not.toBeInTheDocument();
    fireEvent.click(button('현재 기준으로 보기'));

    // 56 × 25% + 79 × 50% + 83 × 25% = 74.25 → 74점
    expect(
      await screen.findByText('74점', {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('가격 25%, 출퇴근 50%, 생활 25%'),
    ).toBeInTheDocument();

    fireEvent.click(button('입력 화면으로 돌아가기'));
    expect(
      await screen.findByRole('heading', { name: /마음에 든 집의/ }),
    ).toBeInTheDocument();
    expect(screen.getByDisplayValue('1000')).toBeInTheDocument();
  });

  it('현재 기준으로 연 결과에서 나가면 입력 화면이 아니라 저장한 집 상세로 돌아간다', async () => {
    await seed(1);
    const criteria = JSON.parse(
      sessionStorage.getItem('livehere:mock-criteria')!,
    );
    sessionStorage.setItem(
      'livehere:mock-criteria',
      JSON.stringify({
        ...criteria,
        preset: 'COMMUTE',
        weights: { price: 25, commute: 50, amenity: 25 },
      }),
    );
    const { items } = await evaluation.getSavedEvaluations(0);
    const detail = `/saved/${items[0].id}`;
    // 나가기는 방문 기록 칸 번호로 판단하므로 BrowserRouter로 홈 → 저장한 집 → 상세 기록을 만든다
    window.history.replaceState({ usr: null, key: 'home', idx: 0 }, '', '/');
    window.history.pushState({ usr: null, key: 'list', idx: 1 }, '', '/saved');
    window.history.pushState({ usr: null, key: 'detail', idx: 2 }, '', detail);
    render(
      <QueryClientProvider client={createQueryClient()}>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </QueryClientProvider>,
    );
    fireEvent.click(
      await screen.findByRole('button', { name: '현재 기준으로 보기' }),
    );
    await screen.findByText('74점', {}, { timeout: 3000 });

    fireEvent.click(button('나가기'));
    fireEvent.click(await screen.findByRole('button', { name: '그냥 나가기' }));
    await waitFor(() => expect(window.location.pathname).toBe(detail));
  });

  it('503이면 입력을 그대로 두고 다시 시도할 수 있다', async () => {
    fail.reevaluate = new ApiError(503, 'REEVALUATION_UNAVAILABLE', '');
    await openDetail();
    fireEvent.click(button('현재 시세로 다시 확인하기'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '집 위치를 불러오지 못했어요.',
    );
    expect(
      screen.getByRole('region', { name: '저장한 조건' }),
    ).toBeInTheDocument();

    fail.reevaluate = null;
    fireEvent.click(button('다시 시도'));
    expect(
      await screen.findByText('71점', {}, { timeout: 3000 }),
    ).toBeInTheDocument();
  });

  it('422면 같은 주소로 다시 하지 않고 주소 검색으로 보낸다', async () => {
    fail.reevaluate = new ApiError(422, 'REEVALUATION_ADDRESS_NOT_FOUND', '');
    await openDetail();
    fireEvent.click(button('현재 시세로 다시 확인하기'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '주소를 다시 검색해서 확인해 주세요.',
    );
    expect(
      screen.queryByRole('button', { name: '다시 시도' }),
    ).not.toBeInTheDocument();
    expect(button('주소 다시 검색하기')).toBeInTheDocument();
  });

  it('하루 확인 횟수를 다 쓰면 내일 다시 하라고 안내하고 버튼을 막는다', async () => {
    fail.reevaluate = new ApiError(429, 'DAILY_CHECK_LIMIT_EXCEEDED', '');
    await openDetail();
    fireEvent.click(button('현재 시세로 다시 확인하기'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '오늘은 확인 횟수를 다 썼어요.',
    );
    expect(button('오늘은 더 확인할 수 없어요')).toBeDisabled();
    expect(
      screen.queryByRole('button', { name: '다시 시도' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '주소 다시 검색하기' }),
    ).not.toBeInTheDocument();
  });

  it('1분 한도를 넘으면 잠시 뒤 다시 시도할 수 있다', async () => {
    fail.reevaluate = new ApiError(429, 'TOO_MANY_REQUESTS', '');
    await openDetail();
    fireEvent.click(button('현재 시세로 다시 확인하기'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '1분 뒤에 다시 시도해 주세요.',
    );
    expect(button('다시 시도')).toBeEnabled();
  });

  it('삭제 확인 창은 휴대폰 뒤로 가기로 닫히고 상세에 남는다', async () => {
    await openDetail();
    fireEvent.click(button('삭제'));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();

    await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
    fireEvent.click(button('휴대폰 뒤로 가기'));
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: '봉천동 빌라 24㎡' }),
    ).toBeInTheDocument();
  });

  it('지우기 전에 한 번 묻고, 지우면 목록으로 간다 (D3)', async () => {
    await openDetail();
    fireEvent.click(button('삭제'));
    const dialog = screen.getByRole('alertdialog', {
      name: '이 기록을 지울까요?',
    });
    expect(within(dialog).getByRole('button', { name: '취소' })).toHaveFocus();
    expect(button('삭제').closest('[inert]')).not.toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: '지우기' }));
    await waitFor(() =>
      expect(
        within(dialog).getByRole('button', { name: '취소' }),
      ).toBeDisabled(),
    );
    expect(
      await screen.findByRole('heading', { name: '아직 저장한 집이 없어요' }),
    ).toBeInTheDocument();

    // 지운 기록 화면이 휴대폰 뒤로 가기에 남지 않는다
    fireEvent.click(button('휴대폰 뒤로 가기'));
    expect(
      screen.queryByText('이미 지웠거나 찾을 수 없는 기록이에요.'),
    ).not.toBeInTheDocument();
  });

  it('상세 주소로 바로 들어와 지워도 목록으로 간다', async () => {
    await seed(1);
    const [item] = (await evaluation.getSavedEvaluations(0)).items;
    renderAt(`/saved/${item!.id}`);
    await screen.findByRole('heading', { name: '봉천동 빌라 24㎡' });
    fireEvent.click(button('삭제'));
    const dialog = screen.getByRole('alertdialog', {
      name: '이 기록을 지울까요?',
    });
    // 휴대폰 뒤로 가기 가드가 쌓인 뒤에 지운다
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
    fireEvent.click(within(dialog).getByRole('button', { name: '지우기' }));

    expect(
      await screen.findByRole('heading', { name: '아직 저장한 집이 없어요' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('이미 지웠거나 찾을 수 없는 기록이에요.'),
    ).not.toBeInTheDocument();
  });

  it('없는 기록이면 목록으로 안내한다', async () => {
    renderAt('/saved/00000000-0000-0000-0000-000000000000');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '이미 지웠거나 찾을 수 없는 기록이에요.',
    );
  });
});

describe('S2S 기록 정리', () => {
  it('100개가 차면 지울 기록을 골라 지우고 보던 결과를 바로 저장한다', async () => {
    await seed(100);
    renderAt('/check');
    await screen.findByRole('radio', {
      name: '빌라, 원룸 건물',
      checked: true,
    });
    fireEvent.change(screen.getByPlaceholderText('주소나 건물명'), {
      target: { value: '신림' },
    });
    fireEvent.click(await screen.findByRole('button', { name: /신림로 59/ }));
    fireEvent.change(screen.getByLabelText('생각하는 보증금'), {
      target: { value: '500' },
    });
    fireEvent.change(screen.getByLabelText('생각하는 월세'), {
      target: { value: '50' },
    });
    fireEvent.click(
      await screen.findByRole('button', { name: '내 기준으로 확인하기' }),
    );
    fireEvent.click(
      await screen.findByRole(
        'button',
        { name: '결과 저장' },
        { timeout: 3000 },
      ),
    );

    const full = await screen.findByRole('alertdialog', {
      name: '저장 공간이 다 찼어요',
    });
    fireEvent.click(
      within(full).getByRole('button', { name: '기록 정리하기' }),
    );
    const sheet = await screen.findByRole('dialog', {
      name: '지울 기록을 골라 주세요',
    });
    expect(await within(sheet).findByText(/100 \/ 100/)).toBeInTheDocument();
    expect(within(sheet).queryByText(/\d+점/)).not.toBeInTheDocument();

    let release = () => {};
    gate.remove = new Promise((resolve) => {
      release = resolve;
    });
    fireEvent.click(within(sheet).getAllByRole('checkbox')[0]!);
    fireEvent.click(
      within(sheet).getByRole('button', {
        name: '1개 지우고 이 결과 저장하기',
      }),
    );
    // 지우는 중에는 바깥을 눌러도 시트가 닫히지 않는다
    await waitFor(() =>
      expect(
        within(sheet).getByRole('button', { name: '지우는 중…' }),
      ).toBeDisabled(),
    );
    fireEvent.click(sheet.previousElementSibling!);
    expect(
      screen.getByRole('dialog', { name: '지울 기록을 골라 주세요' }),
    ).toBeInTheDocument();
    release();
    expect(
      await screen.findByText(/^저장했어요\./, {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '보기' })).toHaveAttribute(
      'href',
      '/saved',
    );
    expect((await evaluation.getSavedEvaluations(0)).totalElements).toBe(100);
  });
});
