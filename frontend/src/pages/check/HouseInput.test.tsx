import { QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import App from '../../App.tsx';
import { locateHouse, searchHouseAddresses } from '../../api/address.ts';
import { createQueryClient } from '../../api/queryClient.ts';
import { resetSessionForTest, setAccessToken } from '../../api/session.ts';
import {
  invalidFields,
  missingFields,
  toCheckRequest,
  INITIAL_CHECK_DRAFT,
  type CheckDraft,
} from './checkState.ts';

// 기본은 mock 좌표, 실패 테스트에서만 바꾼다
vi.mock('../../api/address.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/address.ts')>();
  return {
    ...actual,
    locateHouse: vi.fn(actual.locateHouse),
    searchHouseAddresses: vi.fn(actual.searchHouseAddresses),
  };
});

function renderCheck(prefill?: CheckDraft) {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter
        initialEntries={[
          { pathname: '/check', state: prefill ? { prefill } : null },
        ]}
      >
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

// 온보딩에서 오피스텔로 기준을 저장해 둔 상태 (mock)
function saveMockCriteria() {
  sessionStorage.setItem(
    'livehere:mock-criteria',
    JSON.stringify({
      workplace: {
        address: '서울특별시 강남구 강남대로 지하 396',
        buildingName: '강남역(2호선)',
        bdMgtSn: '1168010100100000001000001',
      },
      buildingType: 'OFFICETEL',
      amenities: [],
      preset: 'BALANCED',
      weights: { price: 55, commute: 45, amenity: 0 },
    }),
  );
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });

async function chooseLocation() {
  fireEvent.change(screen.getByPlaceholderText('주소나 건물명'), {
    target: { value: '봉천' },
  });
  fireEvent.click(await screen.findByRole('button', { name: /관악 푸르지오/ }));
  // 고른 주소를 좌표로 바꾸는 동안 기다린다
  await waitFor(() =>
    expect(
      screen.queryByText('위치를 확인하고 있어요'),
    ).not.toBeInTheDocument(),
  );
}

beforeEach(() => {
  setAccessToken('test-token');
});

afterEach(() => {
  resetSessionForTest();
  sessionStorage.clear();
});

describe('B1 집 확인하기', () => {
  it('추천 동네는 수정 가능한 검색어로만 채우고 삭제 후 다시 채우지 않는다', () => {
    renderCheck({
      ...INITIAL_CHECK_DRAFT,
      neighborhood: { name: '강남구 삼성동', lat: 37.51, lng: 127.05 },
    });
    const input = screen.getByPlaceholderText('주소나 건물명');
    expect(input).toHaveValue('강남구 삼성동');
    expect(button('검색 결과에서 주소를 선택해 주세요')).toBeDisabled();
    fireEvent.change(input, { target: { value: '삼성동 다른 집' } });
    fireEvent.blur(input);
    expect(input).toHaveValue('삼성동 다른 집');
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('생각하는 보증금'), {
      target: { value: '1000' },
    });
    expect(input).toHaveValue('');
  });

  it('일반 진입에는 추천 검색어를 넣지 않는다', () => {
    renderCheck();
    expect(screen.getByPlaceholderText('주소나 건물명')).toHaveValue('');
  });
  it('선택하지 않은 검색어도 홈 이동 전에 확인하고 취소하면 유지한다', () => {
    renderCheck();
    const input = screen.getByPlaceholderText('주소나 건물명');
    fireEvent.change(input, { target: { value: '잠실' } });
    fireEvent.click(button('홈으로'));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    fireEvent.click(button('취소'));
    expect(input).toHaveValue('잠실');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('입력이 없어도 홈 이동을 확인한다', () => {
    renderCheck();
    fireEvent.click(button('홈으로'));
    expect(
      screen.getByRole('alertdialog', { name: '홈으로 이동할까요?' }),
    ).toBeInTheDocument();
    fireEvent.click(button('이동'));
    expect(
      screen.queryByPlaceholderText('주소나 건물명'),
    ).not.toBeInTheDocument();
  });

  it('검색어가 바뀌면 디바운스와 새 응답을 기다리는 동안 이전 후보를 숨긴다', async () => {
    renderCheck();
    const input = screen.getByPlaceholderText('주소나 건물명');
    fireEvent.change(input, { target: { value: '봉천' } });
    await screen.findByRole('button', { name: /관악 푸르지오/ });
    let finish!: (
      value: Awaited<ReturnType<typeof searchHouseAddresses>>,
    ) => void;
    vi.mocked(searchHouseAddresses).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    fireEvent.change(input, { target: { value: '새주소' } });
    expect(screen.queryByRole('list', { name: '위치 검색 결과' })).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('검색하는 중');
    await waitFor(() => expect(finish).toBeDefined());
    expect(screen.queryByRole('button', { name: /관악 푸르지오/ })).toBeNull();
    // 요청이 진행 중이어도 입력을 지우면 늦게 도착한 결과를 보여주지 않는다.
    fireEvent.change(input, { target: { value: '' } });
    await act(async () =>
      finish([
        {
          address: '서울 테스트로 1',
          buildingName: '늦은 후보',
          bdMgtSn: '1',
        },
      ]),
    );
    expect(screen.queryByRole('button', { name: /늦은 후보/ })).toBeNull();
  });

  it('입력만 한 주소는 빈 칸이 아니라 검색 결과 선택이 필요하다고 안내한다', async () => {
    saveMockCriteria();
    renderCheck();
    await screen.findByRole('radio', { name: '오피스텔', checked: true });
    fireEvent.change(screen.getByPlaceholderText('주소나 건물명'), {
      target: { value: '봉천' },
    });
    fireEvent.blur(screen.getByPlaceholderText('주소나 건물명'));
    expect(
      screen.getByText('검색 결과에서 주소를 선택해 주세요', { selector: 'p' }),
    ).toBeInTheDocument();
    expect(button('검색 결과에서 주소를 선택해 주세요')).toBeDisabled();
  });

  it('나의 기준의 건물 종류를 미리 고른다', async () => {
    saveMockCriteria();
    renderCheck();
    expect(
      await screen.findByRole('radio', { name: '오피스텔', checked: true }),
    ).toBeInTheDocument();
  });

  it('빈 칸이 있으면 버튼이 꺼지고 남은 개수를 알려 준다 (E1)', async () => {
    saveMockCriteria();
    renderCheck();
    await screen.findByRole('radio', { name: '오피스텔', checked: true });
    expect(button('빈 칸 3개를 채워 주세요')).toBeDisabled();

    // 손대고 비워 둔 칸에만 빨간 안내
    expect(
      screen.queryByText('월세를 넣어 주세요. 없으면 0'),
    ).not.toBeInTheDocument();
    fireEvent.blur(screen.getByLabelText('생각하는 월세'));
    expect(
      screen.getByText('월세를 넣어 주세요. 없으면 0'),
    ).toBeInTheDocument();
    fireEvent.blur(screen.getByPlaceholderText('주소나 건물명'));
    expect(screen.getByText('주소나 건물명을 넣어 주세요')).toBeInTheDocument();
  });

  it('고른 주소의 위치를 못 찾으면 안내하고 위치를 빈 칸으로 둔다', async () => {
    vi.mocked(locateHouse).mockResolvedValueOnce(null);
    saveMockCriteria();
    renderCheck();
    await screen.findByRole('radio', { name: '오피스텔', checked: true });
    await chooseLocation();
    expect(
      screen.getByText(
        '이 주소의 위치를 찾지 못했어요. 다른 주소로 찾아 주세요.',
      ),
    ).toBeInTheDocument();
    expect(button('검색 결과에서 주소를 선택해 주세요')).toBeDisabled();
  });

  it('좌표 변환이 실패하면 결과 없음이 아니라 다시 고르라고 안내한다', async () => {
    vi.mocked(locateHouse).mockRejectedValueOnce(new Error('kakao'));
    saveMockCriteria();
    renderCheck();
    await screen.findByRole('radio', { name: '오피스텔', checked: true });
    await chooseLocation();
    expect(
      screen.getByText('위치를 확인하지 못했어요. 잠시 후 다시 골라 주세요.'),
    ).toBeInTheDocument();
    expect(button('검색 결과에서 주소를 선택해 주세요')).toBeDisabled();
  });

  it('좌표를 찾는 중에 입력을 지우면, 늦게 온 이전 좌표로 위치를 채우지 않는다', async () => {
    let resolveLocate: (
      value: Awaited<ReturnType<typeof locateHouse>>,
    ) => void = () => {};
    vi.mocked(locateHouse).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveLocate = resolve;
      }),
    );
    saveMockCriteria();
    renderCheck();
    await screen.findByRole('radio', { name: '오피스텔', checked: true });
    const input = screen.getByPlaceholderText('주소나 건물명');
    fireEvent.change(input, { target: { value: '봉천' } });
    fireEvent.click(
      await screen.findByRole('button', { name: /관악 푸르지오/ }),
    );
    fireEvent.change(input, { target: { value: '' } });

    // 이전 선택의 응답이 늦게 도착한다
    await act(async () =>
      resolveLocate({
        address: '서울특별시 관악구 봉천로 123 (봉천동)',
        buildingName: '관악 푸르지오',
        bdMgtSn: '1162010100117140000000001',
        lat: 37.4836,
        lng: 126.9472,
        dongName: '봉천동',
      }),
    );
    fireEvent.change(screen.getByLabelText('생각하는 보증금'), {
      target: { value: '1000' },
    });
    fireEvent.change(screen.getByLabelText('생각하는 월세'), {
      target: { value: '60' },
    });
    expect(button('빈 칸 1개를 채워 주세요')).toBeDisabled();
    expect(input).toHaveValue('');
  });

  // 줄바꿈(<br>) 앞뒤 문장이 복사나 스크린리더에서 "않아요.지금은"처럼 붙지 않는다
  it('줄바꿈한 안내도 마침표 뒤에 띄어쓰기가 있다', async () => {
    renderCheck();
    expect(
      screen.getByText(/받지 않아요\. 지금은 서울 집만/),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText('주소나 건물명'), {
      target: { value: '판교역로' },
    });
    expect(
      await screen.findByText(/서울에 없어요\. 서울 안의/),
    ).toBeInTheDocument();
  });

  it('주소를 고르면 어느 주소로 확인하는지 알려 준다', async () => {
    renderCheck();
    expect(
      screen.queryByRole('region', { name: '선택한 집 위치' }),
    ).not.toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText('주소나 건물명'), {
      target: { value: '봉천' },
    });
    expect(
      screen.queryByRole('region', { name: '선택한 집 위치' }),
    ).not.toBeInTheDocument();
    await chooseLocation();
    expect(
      screen.getByRole('region', { name: '선택한 집 위치' }),
    ).toHaveTextContent('서울특별시 관악구 봉천로 123 (봉천동)');
    fireEvent.change(screen.getByPlaceholderText('주소나 건물명'), {
      target: { value: '' },
    });
    expect(
      screen.queryByRole('region', { name: '선택한 집 위치' }),
    ).not.toBeInTheDocument();
  });

  it('위치 변경은 선택을 해제하고 주소 검색창에 포커스를 돌린다', async () => {
    renderCheck();
    await chooseLocation();
    fireEvent.click(button('집 위치 변경'));
    expect(
      screen.queryByRole('region', { name: '선택한 집 위치' }),
    ).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText('주소나 건물명')).toHaveFocus();
    expect(button('검색 결과에서 주소를 선택해 주세요')).toBeDisabled();
  });

  it('기준이 없으면 건물 종류도 빈 칸으로 센다', async () => {
    renderCheck();
    expect(
      await screen.findByText('빈 칸 4개를 채워 주세요'),
    ).toBeInTheDocument();
  });

  it('모두 채우면 월세로 치면을 보여 주고 다음 단계로 넘긴다', async () => {
    saveMockCriteria();
    renderCheck();
    await screen.findByRole('radio', { name: '오피스텔', checked: true });

    await chooseLocation();
    fireEvent.change(screen.getByLabelText('생각하는 보증금'), {
      target: { value: '1000' },
    });
    fireEvent.change(screen.getByLabelText('생각하는 월세'), {
      target: { value: '60' },
    });

    // 칸을 벗어나면 올바른 금액에 쉼표를 붙인다
    fireEvent.blur(screen.getByLabelText('생각하는 보증금'));
    expect(screen.getByLabelText('생각하는 보증금')).toHaveValue('1,000');
    expect(
      screen.getByRole('heading', { name: '월세로 치면 65.1만원' }),
    ).toBeInTheDocument();
    expect(screen.getByText('전용 19~29㎡ 집과 비교해요')).toBeInTheDocument();

    fireEvent.click(button('내 기준으로 확인하기'));
    expect(
      screen.getByRole('heading', { name: '집 조건을 확인하고 있어요' }),
    ).toBeInTheDocument();
  });
});

describe('B1 금액 입력 검사 (리뷰 반영 회귀 테스트)', () => {
  // 위치와 건물 종류는 채워 두고 금액만 바꿔 본다
  async function renderWithLocation() {
    saveMockCriteria();
    renderCheck();
    await screen.findByRole('radio', { name: '오피스텔', checked: true });
    await chooseLocation();
  }

  const typeMoney = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });

  it('붙여넣은 1,000과 0은 그대로 받아 계산하고 다음 단계로 갈 수 있다', async () => {
    await renderWithLocation();
    typeMoney('생각하는 보증금', '1,000');
    typeMoney('생각하는 월세', '0');

    expect(
      screen.getByRole('heading', { name: '월세로 치면 5.1만원' }),
    ).toBeInTheDocument();
    expect(button('내 기준으로 확인하기')).toBeEnabled();
    fireEvent.click(button('내 기준으로 확인하기'));
    expect(
      screen.getByRole('heading', { name: '집 조건을 확인하고 있어요' }),
    ).toBeInTheDocument();
  });

  it('60.5는 605로 바뀌지 않고 정수로 넣으라고 알리며, 계산과 다음 단계를 막는다', async () => {
    await renderWithLocation();
    typeMoney('생각하는 보증금', '1000');
    typeMoney('생각하는 월세', '60.5');
    fireEvent.blur(screen.getByLabelText('생각하는 월세'));

    expect(screen.getByLabelText('생각하는 월세')).toHaveValue('60.5');
    expect(screen.getByLabelText('생각하는 월세')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(
      screen.getByText('만원 단위 정수로 입력해 주세요'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: /월세로 치면/ }),
    ).not.toBeInTheDocument();
    expect(button('금액을 다시 확인해 주세요')).toBeDisabled();
  });

  it('-60은 60으로 바뀌지 않고 0 이상으로 넣으라고 알리며, 계산과 다음 단계를 막는다', async () => {
    await renderWithLocation();
    typeMoney('생각하는 보증금', '-60');
    typeMoney('생각하는 월세', '60');
    fireEvent.blur(screen.getByLabelText('생각하는 보증금'));

    expect(screen.getByLabelText('생각하는 보증금')).toHaveValue('-60');
    expect(screen.getByText('0 이상으로 입력해 주세요')).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: /월세로 치면/ }),
    ).not.toBeInTheDocument();
    expect(button('금액을 다시 확인해 주세요')).toBeDisabled();
  });

  it('글자와 잘못된 쉼표도 오류로 알리고 막는다', async () => {
    await renderWithLocation();
    typeMoney('생각하는 보증금', '1,00');
    typeMoney('생각하는 월세', '60만원');

    expect(screen.getByText('쉼표 위치를 확인해 주세요')).toBeInTheDocument();
    expect(screen.getByText('숫자만 입력해 주세요')).toBeInTheDocument();
    expect(button('금액을 다시 확인해 주세요')).toBeDisabled();
  });

  it('잘못된 값을 고치면 다시 진행할 수 있다', async () => {
    await renderWithLocation();
    typeMoney('생각하는 보증금', '1000');
    typeMoney('생각하는 월세', '60.5');
    expect(button('금액을 다시 확인해 주세요')).toBeDisabled();

    typeMoney('생각하는 월세', '60');
    expect(
      screen.queryByText('만원 단위 정수로 입력해 주세요'),
    ).not.toBeInTheDocument();
    expect(button('내 기준으로 확인하기')).toBeEnabled();
  });

  it('면적 크기 구간 선택(잘 모르겠어요)은 없다 (#180)', async () => {
    renderCheck();
    await screen.findByRole('radio', { name: '9평' });
    expect(
      screen.queryByRole('button', { name: '잘 모르겠어요 ›' }),
    ).not.toBeInTheDocument();
  });

  it('9평을 누르면 29.8㎡로 맞추고 그 버튼을 고른 것으로 보여 준다', async () => {
    renderCheck();
    fireEvent.click(await screen.findByRole('radio', { name: '9평' }));
    expect(button('전용면적 29.8㎡, 눌러서 직접 입력')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '9평' })).toBeChecked();
  });

  it('평으로 바꾸면 면적을 평으로 보여 준다', async () => {
    renderCheck();
    fireEvent.click(await screen.findByRole('radio', { name: '평' }));
    expect(button('전용면적 7.3평, 눌러서 직접 입력')).toBeInTheDocument();
  });

  it('면적 숫자(연필 아이콘)를 누르면 직접 입력이 열린다', async () => {
    renderCheck();
    fireEvent.click(
      await screen.findByRole('button', {
        name: '전용면적 24㎡, 눌러서 직접 입력',
      }),
    );
    expect(screen.getByLabelText('전용면적 (㎡)')).toHaveValue('24');
  });

  it('슬라이더 막대는 손가락을 받지 않고, 손잡이를 가로로 끌어야 값이 바뀐다', async () => {
    renderCheck();
    const slider = await screen.findByRole('slider');
    const handle = slider.nextElementSibling as HTMLElement;
    const track = slider.parentElement as HTMLElement;
    track.getBoundingClientRect = () =>
      ({ left: 0, width: 346, top: 0, height: 44 }) as DOMRect;
    handle.setPointerCapture = () => {};

    fireEvent.pointerDown(handle, { clientX: 70 });
    expect(slider).toHaveValue('24');

    // 손잡이 반지름 11px 안쪽부터: 11 + (346 - 22) * (60 - 10) / 75 = 227
    fireEvent.pointerMove(handle, { clientX: 227 });
    fireEvent.pointerUp(handle);
    expect(slider).toHaveValue('60');

    fireEvent.pointerMove(handle, { clientX: 23 });
    expect(slider).toHaveValue('60');
  });

  it('㎡로 10보다 작게 넣으면 평인지 묻고 바꿔 준다', async () => {
    renderCheck();
    fireEvent.click(
      await screen.findByRole('button', { name: /전용면적 24㎡/ }),
    );
    const input = screen.getByLabelText('전용면적 (㎡)');
    fireEvent.change(input, { target: { value: '8' } });
    fireEvent.blur(input);

    expect(
      screen.getByText(/8㎡는 너무 작아요. 평으로 입력하신 건가요?/),
    ).toBeInTheDocument();
    fireEvent.click(button('8평(26.4㎡)으로 바꾸기'));
    expect(button('전용면적 8평, 눌러서 직접 입력')).toBeInTheDocument();
  });
});

describe('B1 면적 범위 검사 (리뷰 반영 회귀 테스트)', () => {
  // 위치, 건물 종류, 금액을 모두 채워서 면적만 문제인 상태를 만든다
  async function renderFilled() {
    saveMockCriteria();
    renderCheck();
    await screen.findByRole('radio', { name: '오피스텔', checked: true });
    await chooseLocation();
    fireEvent.change(screen.getByLabelText('생각하는 보증금'), {
      target: { value: '1000' },
    });
    fireEvent.change(screen.getByLabelText('생각하는 월세'), {
      target: { value: '60' },
    });
    expect(button('내 기준으로 확인하기')).toBeEnabled();
  }

  const typeArea = (value: string) => {
    fireEvent.click(
      screen.getByRole('button', { name: /전용면적 .*눌러서 직접 입력/ }),
    );
    const input = screen.getByRole('textbox', {
      name: /^전용면적 \((㎡|평)\)$/,
    });
    fireEvent.change(input, { target: { value } });
    fireEvent.blur(input);
  };

  it.each(['0', '999'])(
    '잘못된 면적 %s를 그대로 표시하고 다시 입력해 복구한다',
    async (value) => {
      await renderFilled();
      typeArea(value);
      expect(button(`전용면적 ${value}㎡, 눌러서 직접 입력`)).toBeVisible();
      expect(button('면적을 다시 확인해 주세요')).toBeDisabled();
      fireEvent.click(button(`전용면적 ${value}㎡, 눌러서 직접 입력`));
      const input = screen.getByRole('textbox', { name: '전용면적 (㎡)' });
      expect(input).toHaveValue(value);
      fireEvent.change(input, { target: { value: '30' } });
      fireEvent.blur(input);
      expect(button('전용면적 30㎡, 눌러서 직접 입력')).toBeVisible();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(button('내 기준으로 확인하기')).toBeEnabled();
    },
  );

  it('잘못된 면적을 비우거나 평수 칩으로 고르면 정상값과 오류 상태를 함께 복구한다', async () => {
    await renderFilled();
    typeArea('999');
    typeArea('');
    expect(button('전용면적 24㎡, 눌러서 직접 입력')).toBeVisible();
    expect(button('내 기준으로 확인하기')).toBeEnabled();
    typeArea('0');
    fireEvent.click(screen.getByRole('radio', { name: '9평' }));
    expect(button('전용면적 29.8㎡, 눌러서 직접 입력')).toBeVisible();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(button('내 기준으로 확인하기')).toBeEnabled();
  });

  it('1㎡는 평으로 바꿔도 3.3㎡라 바꾸기를 권하지 않고, 이전 면적으로 넘어가지 않게 막는다', async () => {
    await renderFilled();
    typeArea('1');

    expect(screen.getByRole('alert')).toHaveTextContent(
      '1㎡는 너무 작아요. 전용면적은 10에서 85㎡ 사이로 넣어 주세요.',
    );
    expect(
      screen.queryByRole('button', { name: '1평(3.3㎡)으로 바꾸기' }),
    ).not.toBeInTheDocument();
    expect(button('면적을 다시 확인해 주세요')).toBeDisabled();
  });

  it('보증금과 월세가 둘 다 0이면 막고, 하나만 0이면 진행한다 (#180)', async () => {
    await renderFilled();
    const deposit = screen.getByLabelText('생각하는 보증금');
    const rent = screen.getByLabelText('생각하는 월세');
    fireEvent.change(deposit, { target: { value: '0' } });
    expect(button('내 기준으로 확인하기')).toBeEnabled();
    fireEvent.change(rent, { target: { value: '0' } });
    expect(screen.getByRole('alert')).toHaveTextContent(
      '보증금이나 월세 중 하나는 넣어 주세요',
    );
    expect(button('금액을 다시 확인해 주세요')).toBeDisabled();
    fireEvent.change(deposit, { target: { value: '30000' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(button('내 기준으로 확인하기')).toBeEnabled();
  });

  it('점만 넣은 면적은 이전 값으로 조용히 넘어가지 않고 막는다', async () => {
    await renderFilled();
    typeArea('.');

    expect(screen.getByRole('alert')).toHaveTextContent(
      '면적은 숫자로 넣어 주세요. (예: 24.5)',
    );
    expect(button('면적을 다시 확인해 주세요')).toBeDisabled();
  });

  it('면적 칸은 붙여넣어도 정수 3자리, 소수 1자리까지만 받는다 (#180)', async () => {
    await renderFilled();
    fireEvent.click(
      screen.getByRole('button', { name: /전용면적 .*눌러서 직접 입력/ }),
    );
    const input = screen.getByRole('textbox', { name: '전용면적 (㎡)' });
    expect(input).toHaveAttribute('maxLength', '5');
    fireEvent.change(input, { target: { value: '23.149' } });
    expect(input).toHaveValue('23.1');
    fireEvent.change(input, { target: { value: '123456' } });
    expect(input).toHaveValue('123');
  });

  it('평 단위로 1평(3.3㎡)을 넣어도 거부한다', async () => {
    await renderFilled();
    fireEvent.click(screen.getByRole('radio', { name: '평' }));
    typeArea('1');

    expect(screen.getByRole('alert')).toHaveTextContent(
      '전용면적은 10에서 85㎡ 사이로 넣어 주세요.',
    );
    expect(button('면적을 다시 확인해 주세요')).toBeDisabled();
  });

  it('8㎡는 8평(26.4㎡)으로 바꾸기를 권하고, 누르면 정상 반영된다', async () => {
    await renderFilled();
    typeArea('8');

    expect(button('면적을 다시 확인해 주세요')).toBeDisabled();
    fireEvent.click(button('8평(26.4㎡)으로 바꾸기'));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(button('전용면적 8평, 눌러서 직접 입력')).toBeInTheDocument();
    expect(button('내 기준으로 확인하기')).toBeEnabled();
  });

  it('85㎡를 넘게 넣으면(86㎡) 막고, 슬라이더로 범위 안 값을 고르면 다시 진행할 수 있다', async () => {
    await renderFilled();
    typeArea('86');

    expect(screen.getByRole('alert')).toHaveTextContent(
      '전용면적은 10에서 85㎡ 사이로 넣어 주세요.',
    );
    expect(button('면적을 다시 확인해 주세요')).toBeDisabled();

    fireEvent.change(screen.getByRole('slider'), { target: { value: '30' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(button('내 기준으로 확인하기')).toBeEnabled();
  });
});

describe('넘기는 값 (평가 API 요청)', () => {
  const location = {
    address: '서울특별시 관악구 장군봉3길 33 (봉천동)',
    buildingName: null,
    bdMgtSn: '1162010100115220022028589',
    lat: 37.4812,
    lng: 126.9416,
    dongName: '봉천동',
  };

  it('빈 칸을 센다', () => {
    expect(missingFields(INITIAL_CHECK_DRAFT)).toEqual([
      'location',
      'deposit',
      'monthlyRent',
    ]);
  });

  it('입력한 전용면적을 요청에 담는다', () => {
    const draft = {
      ...INITIAL_CHECK_DRAFT,
      location,
      depositText: '1,000',
      monthlyRentText: '60',
    };
    expect(toCheckRequest(draft, 'VILLA')).toEqual({
      lat: 37.4812,
      lng: 126.9416,
      bdMgtSn: '1162010100115220022028589',
      locationSource: 'ADDRESS',
      placeName: '서울특별시 관악구 장군봉3길 33 (봉천동)',
      buildingName: null,
      dongName: '봉천동',
      buildingType: 'VILLA',
      deposit: 1000,
      monthlyRent: 60,
      exclusiveArea: 24,
    });
  });

  it('잘못된 금액은 다른 금액으로 바뀌어 요청에 들어가지 않는다', () => {
    const draft = { ...INITIAL_CHECK_DRAFT, location, depositText: '1000' };
    expect(invalidFields({ ...draft, monthlyRentText: '60.5' })).toEqual([
      'monthlyRent',
    ]);
    expect(
      toCheckRequest({ ...draft, monthlyRentText: '60.5' }, 'VILLA'),
    ).toBeNull();
    expect(
      toCheckRequest({ ...draft, monthlyRentText: '-60' }, 'VILLA'),
    ).toBeNull();
    expect(
      toCheckRequest({ ...draft, monthlyRentText: '0' }, 'VILLA'),
    ).toMatchObject({ deposit: 1000, monthlyRent: 0 });
    expect(
      toCheckRequest(
        { ...draft, depositText: '0', monthlyRentText: '0' },
        'VILLA',
      ),
    ).toBeNull();
  });

  it('면적이 범위 밖이거나 안내가 남아 있으면 요청을 만들지 않는다', () => {
    const draft = {
      ...INITIAL_CHECK_DRAFT,
      location,
      depositText: '1000',
      monthlyRentText: '60',
    };
    expect(
      toCheckRequest({ ...draft, exclusiveArea: 3.3 }, 'VILLA'),
    ).toBeNull();
    expect(
      toCheckRequest({ ...draft, exclusiveArea: 151 }, 'VILLA'),
    ).toBeNull();
    expect(
      toCheckRequest({ ...draft, areaError: '범위 밖' }, 'VILLA'),
    ).toBeNull();
    expect(
      toCheckRequest({ ...draft, exclusiveArea: 26.4 }, 'VILLA'),
    ).toMatchObject({ exclusiveArea: 26.4 });
  });
});
