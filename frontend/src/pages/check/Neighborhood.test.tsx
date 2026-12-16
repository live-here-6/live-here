// 안내 시간은 useAnalysisGuide.test.tsx에서 검증하고, 이 테스트는 화면 기능에 집중한다.
vi.mock('../check/useAnalysisGuide.ts', () => ({
  useAnalysisGuide: () => false,
}));
import { QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from '@testing-library/react';
import { BrowserRouter, MemoryRouter } from 'react-router';
import App from '../../App.tsx';
import { ApiError } from '../../api/client.ts';
import * as criteriaApi from '../../api/criteria.ts';
import * as evaluation from '../../api/evaluation.ts';
import { MOCK_TERMS_AGREED_KEY } from '../../api/mock.ts';
import * as neighborhood from '../../api/neighborhood.ts';
import * as kakaoMap from '../../api/kakaoMap.ts';
import { createQueryClient } from '../../api/queryClient.ts';
import { resetSessionForTest, setAccessToken } from '../../api/session.ts';
import type { Weights } from '../../constants/score.ts';
import { FROM_SAVED_STATE, type CheckRequest } from './checkState.ts';

const api = {
  mapCalls: [] as CheckRequest[],
  mapFails: false,
  evaluated: [] as CheckRequest[],
  amenityCalls: [] as { lat: number; lng: number; types: string[] }[],
  recommended: [] as CheckRequest[],
  resultScores: [] as (number | null)[],
  weights: [] as (Weights | null)[],
  recommendCalls: 0,
  good: false,
  criteriaFails: false,
  recommendError: null as Error | null,
};
vi.mock('../../api/kakaoMap.ts', async (importActual) => ({
  ...(await importActual<typeof kakaoMap>()),
  loadKakaoMaps: () => Promise.reject(new Error('SDK unavailable in test')),
  dealLocation: () => Promise.resolve(null),
}));
vi.mock('../../api/criteria.ts', async (importActual) => {
  const actual = await importActual<typeof criteriaApi>();
  return {
    ...actual,
    getCriteria: () =>
      api.criteriaFails
        ? Promise.reject(new ApiError(400, undefined, '기준 조회 실패'))
        : actual.getCriteria(),
  };
});
vi.mock('../../api/evaluation.ts', async (importActual) => {
  const actual = await importActual<typeof evaluation>();
  return {
    ...actual,
    getAmenities: (lat: number, lng: number, types: string[]) => {
      api.amenityCalls.push({ lat, lng, types });
      return actual.getAmenities(lat, lng, types as never);
    },
    getNearbyPrices: (check: CheckRequest) => {
      api.mapCalls.push(check);
      return api.mapFails
        ? Promise.reject(new ApiError(400, undefined, '지도 거래 조회 실패'))
        : actual.getNearbyPrices(check);
    },
    evaluateHouse: async (check: CheckRequest) => {
      api.evaluated.push(check);
      const result = await actual.evaluateHouse(check);
      return api.good
        ? { ...result, totalScore: 85, displayScore: 85, verdict: 'GOOD' }
        : result;
    },
  };
});
vi.mock('../../api/neighborhood.ts', async (importActual) => {
  const actual = await importActual<typeof neighborhood>();
  return {
    ...actual,
    recommendNeighborhoods: (
      check: CheckRequest,
      resultScore: number | null,
      weights: Weights | null,
    ) => {
      api.recommended.push(check);
      api.resultScores.push(resultScore);
      api.weights.push(weights);
      api.recommendCalls += 1;
      if (api.recommendError) return Promise.reject(api.recommendError);
      return actual.recommendNeighborhoods(check, resultScore, weights);
    },
  };
});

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
      weights: { price: 40, commute: 35, amenity: 25 },
    }),
  );
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });

// mock 추천은 월세 70 이상이면 두 곳, 아니면 추천 없음(C3N)
// browser: 방문 기록 칸 번호가 있는 BrowserRouter (되살리기는 칸 번호로 판단한다)
// from: 홈(또는 홈 → 저장한 집) 기록 위에 B1을 연다 (그 화면에서 집 확인하기로 들어온 것처럼)
async function openResult(
  monthlyRent: string,
  browser = false,
  from?: 'home' | 'saved',
  deposit = '1000',
  areaPreset?: string,
) {
  const client = createQueryClient();
  if (browser) window.history.replaceState(null, '', '/check');
  if (from) {
    window.history.replaceState({ usr: null, key: 'home', idx: 0 }, '', '/');
    if (from === 'saved')
      window.history.pushState(
        { usr: null, key: 'saved', idx: 1 },
        '',
        '/saved',
      );
    window.history.pushState(
      {
        usr: from === 'saved' ? FROM_SAVED_STATE : null,
        key: 'check',
        idx: from === 'saved' ? 2 : 1,
      },
      '',
      '/check',
    );
  }
  render(
    <QueryClientProvider client={client}>
      {browser ? (
        <BrowserRouter>
          <App />
        </BrowserRouter>
      ) : (
        <MemoryRouter initialEntries={['/check']}>
          <App />
        </MemoryRouter>
      )}
    </QueryClientProvider>,
  );
  await screen.findByRole('radio', { name: '빌라, 원룸 건물', checked: true });
  fireEvent.change(screen.getByPlaceholderText('주소나 건물명'), {
    target: { value: '봉천' },
  });
  fireEvent.click(await screen.findByRole('button', { name: /관악 푸르지오/ }));
  fireEvent.change(screen.getByLabelText('생각하는 보증금'), {
    target: { value: deposit },
  });
  fireEvent.blur(screen.getByLabelText('생각하는 보증금'));
  if (areaPreset)
    fireEvent.click(screen.getByRole('radio', { name: areaPreset }));
  fireEvent.change(screen.getByLabelText('생각하는 월세'), {
    target: { value: monthlyRent },
  });
  fireEvent.click(
    await screen.findByRole('button', { name: '내 기준으로 확인하기' }),
  );
  const score = await screen.findByText(/^\d+점$/, {}, { timeout: 3000 });
  return { client, resultScore: parseInt(score.textContent!) };
}

beforeEach(() => {
  sessionStorage.setItem(MOCK_TERMS_AGREED_KEY, '1');
  setAccessToken('test-token');
  saveMockCriteria();
  Object.assign(api, {
    mapCalls: [],
    mapFails: false,
    evaluated: [],
    amenityCalls: [],
    recommended: [],
    resultScores: [],
    weights: [],
    recommendCalls: 0,
    good: false,
    criteriaFails: false,
    recommendError: null,
  });
});

afterEach(() => {
  resetSessionForTest();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('C3 더 나은 동네', () => {
  it('집 입력에서 뒤로 온 뒤 지도를 열어도 이전 집의 조건을 유지한다', async () => {
    await openResult('75', true, 'home');
    fireEvent.click(button('더 나은 동네 보기'));
    fireEvent.click(
      await screen.findByRole('button', { name: /신림동/ }, { timeout: 3000 }),
    );
    fireEvent.click(
      await screen.findByRole(
        'button',
        { name: '이 동네에서 집 확인하기' },
        { timeout: 3000 },
      ),
    );
    await screen.findByPlaceholderText('주소나 건물명');
    window.history.back();
    const map = await screen.findByRole('button', {
      name: '주변 거래 지도 보기',
    });
    fireEvent.click(map);
    await waitFor(() => expect(api.mapCalls).toHaveLength(1));
    expect(api.mapCalls[0]).toMatchObject({
      deposit: 1000,
      monthlyRent: 75,
      dongName: '신림동',
    });
    expect(window.location.search).toContain('view=nearby');
    expect(
      screen.queryByPlaceholderText('주소나 건물명'),
    ).not.toBeInTheDocument();
  }, 10_000);

  it('추천 지도는 동 기준 좌표와 이전 금액으로 조회하고 돌아오면 리포트와 입력을 보존한다', async () => {
    await openResult('75', true, 'home');
    fireEvent.click(button('더 나은 동네 보기'));
    fireEvent.click(
      await screen.findByRole('button', { name: /신림동/ }, { timeout: 3000 }),
    );
    const mapButton = await screen.findByRole(
      'button',
      { name: '주변 거래 지도 보기' },
      { timeout: 3000 },
    );
    expect(
      mapButton.compareDocumentPosition(button('이 동네에서 집 확인하기')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(api.mapCalls).toHaveLength(0);
    fireEvent.click(mapButton);
    await screen.findByRole(
      'heading',
      { name: /예시 거래/ },
      { timeout: 3000 },
    );
    expect(api.mapCalls).toEqual([
      expect.objectContaining({
        lat: 37.4842,
        lng: 126.9297,
        bdMgtSn: null,
        deposit: 1000,
        monthlyRent: 75,
        buildingType: 'VILLA',
        exclusiveArea: api.evaluated[0].exclusiveArea,
      }),
    ]);
    expect(screen.getByText('입력한 조건')).toBeVisible();
    expect(
      screen.getByText('입력한 금액을 신림동 실거래가와 비교해요'),
    ).toBeVisible();
    fireEvent.click(button('거래 목록 보기'));
    expect(
      screen.getByRole('region', { name: '주변 거래 목록' }),
    ).toBeVisible();
    fireEvent.click(button('거래 목록 닫기'));
    fireEvent.click(button('홈으로'));
    expect(screen.getByRole('alertdialog')).toBeVisible();
    fireEvent.click(button('취소'));
    window.history.back();
    await screen.findByRole('button', { name: '이 동네에서 집 확인하기' });
    expect(screen.getByRole('article', { name: '가격' })).toHaveTextContent(
      '신림동 거래 38건 기준',
    );
    expect(api.evaluated).toHaveLength(1);
    fireEvent.click(button('주변 거래 지도 보기'));
    await screen.findByRole('heading', { name: /예시 거래/ });
    expect(api.mapCalls).toHaveLength(1);
    fireEvent.click(button('홈으로'));
    fireEvent.click(button('이동'));
    await waitFor(() => expect(window.location.pathname).toBe('/'));
    await waitFor(() => expect(window.history.state.idx).toBe(0));
  }, 10_000);

  it('추천 지도 거래 조회 실패 시 재시도하고 리포트로 돌아갈 수 있다', async () => {
    await openResult('75');
    fireEvent.click(button('더 나은 동네 보기'));
    fireEvent.click(
      await screen.findByRole('button', { name: /신림동/ }, { timeout: 3000 }),
    );
    api.mapFails = true;
    fireEvent.click(
      await screen.findByRole(
        'button',
        { name: '주변 거래 지도 보기' },
        { timeout: 3000 },
      ),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '주변 거래를 불러오지 못했어요.',
    );
    api.mapFails = false;
    fireEvent.click(button('다시 시도'));
    await screen.findByRole(
      'heading',
      { name: /예시 거래/ },
      { timeout: 3000 },
    );
    fireEvent.click(button('결과 화면으로 돌아가기'));
    await screen.findByRole('button', { name: '이 동네에서 집 확인하기' });
    expect(api.mapCalls).toHaveLength(2);
  }, 10_000);

  it('추천에서 홈 이동을 취소하면 남고 확인하면 첫 기록의 홈으로 돌아간다', async () => {
    await openResult('75', true, 'home');
    fireEvent.click(button('더 나은 동네 보기'));
    await screen.findByRole(
      'heading',
      { name: /더 잘 맞는 동네가 있어요/ },
      { timeout: 3000 },
    );
    fireEvent.click(button('홈으로'));
    expect(
      screen.getByText('저장하지 않은 내용은 사라져요.'),
    ).toBeInTheDocument();
    fireEvent.click(button('취소'));
    expect(
      screen.getByRole('heading', { name: /더 잘 맞는 동네가 있어요/ }),
    ).toBeInTheDocument();
    fireEvent.click(button('홈으로'));
    fireEvent.click(button('이동'));
    await waitFor(() => expect(window.location.pathname).toBe('/'));
    await waitFor(() => expect(window.history.state.idx).toBe(0));
  });

  it('저장한 집에서 시작했으면 추천의 X가 확인 뒤 저장한 집으로 돌아간다', async () => {
    await openResult('75', true, 'saved');
    fireEvent.click(button('더 나은 동네 보기'));
    await screen.findByRole(
      'heading',
      { name: /더 잘 맞는 동네가 있어요/ },
      { timeout: 3000 },
    );
    expect(
      screen.queryByRole('button', { name: '홈으로' }),
    ).not.toBeInTheDocument();
    fireEvent.click(button('나가기'));
    expect(
      screen.getByRole('alertdialog', { name: '저장한 집으로 돌아갈까요?' }),
    ).toBeInTheDocument();
    fireEvent.click(button('이동'));
    await waitFor(() => expect(window.location.pathname).toBe('/saved'));
  });

  it('고민각 결과에서 비교 중(C3L)을 거쳐 추천 두 곳을 보여 준다', async () => {
    const { resultScore } = await openResult('75');
    fireEvent.click(button('더 나은 동네 보기'));

    expect(
      screen.getByRole('heading', { name: '주변 동네를 비교하고 있어요' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '홈으로' }),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByRole(
        'heading',
        { name: /더 잘 맞는 동네가 있어요/ },
        { timeout: 3000 },
      ),
    ).toBeInTheDocument();
    // 지금 집 점수는 결과 화면(B3) 점수를 넘겨 그대로 쓴다 (#157 U-05). 집 조건도 B3 요청과 같다
    expect(api.resultScores).toEqual([resultScore]);
    expect(screen.getByText(`${resultScore}점`)).toBeInTheDocument();
    expect(api.recommended[0]).toEqual(api.evaluated[0]);
    // 결과 화면 값을 다시 부르지 않고 그대로 쓴다
    expect(api.evaluated).toHaveLength(1);
    const first = button(/신림동/);
    expect(first).toHaveTextContent(`+${84 - resultScore}점`);
    expect(first).toHaveTextContent('예상 84점');
    expect(first).toHaveTextContent('61.2만원');
    expect(first).toHaveTextContent('지금보다 9% 저렴');
    expect(first).toHaveTextContent('38분');
    expect(first).toHaveTextContent('생활 시설 (예상)70점');
    expect(first).toHaveTextContent('지금보다 9% 저렴거래 38건 기준');
    expect(first).toHaveTextContent('현재 위치에서 1.2km');
    expect(button(/상도동/)).toHaveTextContent(`+${77 - resultScore}점`);

    // 예상 점수 ⓘ는 어림 방법과 추천 조건을 보여 준다
    fireEvent.click(button('예상 점수 안내'));
    const sheet = screen.getByRole('dialog', {
      name: '예상 점수는 이렇게 계산해요',
    });
    expect(sheet).toHaveTextContent(`${resultScore + 10}점 이상인 동네만`);
    expect(sheet).toHaveTextContent('최근 1년 거래가 5건 이상인 동네만');
  });

  it('결과에서 중요도를 바꿨으면 추천도 그 중요도와 바꾼 점수로 본다', async () => {
    await openResult('75');
    fireEvent.click(button('중요도 바꿔 보기 ›'));
    const sheet = screen.getByRole('dialog', { name: '중요도 바꿔 보기' });
    fireEvent.click(within(sheet).getByRole('tab', { name: '가성비' }));
    fireEvent.click(
      within(sheet).getByRole('button', { name: '이 중요도로 보기' }),
    );
    const changed = parseInt(screen.getByText(/^\d+점$/).textContent!);

    fireEvent.click(button('더 나은 동네 보기'));
    await screen.findByRole(
      'heading',
      { name: /더 잘 맞는 동네가 있어요/ },
      { timeout: 3000 },
    );
    expect(api.resultScores).toEqual([changed]);
    expect(api.weights).toEqual([{ price: 60, commute: 25, amenity: 15 }]);
    expect(screen.getByText(`${changed}점`)).toBeInTheDocument();

    // 결과로 돌아와도 바꾼 중요도가 그대로다
    fireEvent.click(button('확인 결과로 돌아가기'));
    expect(await screen.findByText(`${changed}점`)).toBeInTheDocument();
  });

  it('추천 카드를 누르면 같은 조건으로 그 동을 평가하고(C4), 저장 대신 B1로 보낸다', async () => {
    await openResult('75');
    fireEvent.click(button('더 나은 동네 보기'));
    fireEvent.click(
      await screen.findByRole('button', { name: /신림동/ }, { timeout: 3000 }),
    );

    expect(
      await screen.findByText('대안 동네 리포트', {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    await screen.findByText(/^\d+점$/, {}, { timeout: 3000 });
    // C4는 총평가(카카오 경로)를 부르지 않고 동 중심에서 생활 시설만 조회한다
    expect(api.evaluated).toHaveLength(1);
    expect(api.amenityCalls).toEqual([
      { lat: 37.4842, lng: 126.9297, types: ['SUBWAY', 'MART', 'PARK'] },
    ]);
    expect(
      screen.getByText(/관악구 신림동 중심 기준 예상 점수예요/),
    ).toHaveTextContent('정확한 점수는 실제 집 주소로 확인해요.');
    // 출퇴근은 C3 카드와 같은 지하철 기준 예상 시간
    const commute = screen.getByRole('article', { name: '출퇴근' });
    expect(commute).toHaveTextContent('강남역까지 약 38분');
    expect(commute).toHaveTextContent('동 중심에서 지하철 기준 예상 시간');
    expect(commute).toHaveTextContent('79점');
    // 가격 칸은 C3 카드의 비교를 그대로 쓴다
    const price = screen.getByRole('article', { name: '가격' });
    expect(price).toHaveTextContent('보통 가격이 지금보다 9% 저렴해요');
    expect(price).toHaveTextContent('신림동 거래 38건 기준');
    expect(price).toHaveTextContent('98점');
    expect(screen.queryByRole('button', { name: '결과 저장' })).toBeNull();

    // 가격과 출퇴근 ⓘ는 이 동네 값으로 설명한다
    fireEvent.click(button('가격 점수 안내'));
    expect(
      screen.getByRole('dialog', { name: '가격 점수는 이렇게 매겨요' }),
    ).toHaveTextContent('9% 저렴해서 98점이에요');
    fireEvent.click(button('닫기'));
    fireEvent.click(button('출퇴근 점수 안내'));
    const commuteSheet = screen.getByRole('dialog', {
      name: '출퇴근 점수는 이렇게 매겨요',
    });
    expect(commuteSheet).toHaveTextContent('회사까지 약 38분이라 79점이에요');
    expect(commuteSheet).toHaveTextContent('어림하는 방법');
    fireEvent.click(button('닫기'));

    // ‹는 C3로 돌아가고, 목록은 다시 계산하지 않는다
    fireEvent.click(button('더 나은 동네로 돌아가기'));
    expect(
      await screen.findByRole('heading', { name: /더 잘 맞는 동네가 있어요/ }),
    ).toBeInTheDocument();
    expect(api.recommendCalls).toBe(1);

    fireEvent.click(button(/신림동/));
    fireEvent.click(
      await screen.findByRole(
        'button',
        { name: '이 동네에서 집 확인하기' },
        { timeout: 3000 },
      ),
    );
    // 동 이름은 검색어로만 사용하고 기존 매물 조건은 수정할 수 있다.
    expect(await screen.findByPlaceholderText('주소나 건물명')).toHaveValue(
      '관악구 신림동',
    );
    const deposit = screen.getByLabelText('생각하는 보증금');
    const rent = screen.getByLabelText('생각하는 월세');
    expect(deposit).toHaveValue('1,000');
    expect(rent).toHaveValue('75');
    expect(
      screen.getByRole('radio', { name: '빌라, 원룸 건물' }),
    ).toBeChecked();
    expect(button('전용면적 24㎡, 눌러서 직접 입력')).toBeVisible();
    expect(button('검색 결과에서 주소를 선택해 주세요')).toBeDisabled();
    fireEvent.change(deposit, { target: { value: '500' } });
    fireEvent.change(rent, { target: { value: '80' } });
    fireEvent.click(screen.getByRole('radio', { name: '9평' }));
    expect(deposit).toHaveValue('500');
    expect(rent).toHaveValue('80');
    expect(button('전용면적 29.8㎡, 눌러서 직접 입력')).toBeVisible();
    expect(
      screen.getByText(
        '관악구 신림동에서 집을 찾고 있어요. 실제 집 주소를 선택해 주세요.',
      ),
    ).toBeInTheDocument();
    // mock 지연(결과, 추천, C4 평가)을 두 번 거쳐 기본 5초를 넘길 수 있다
  }, 10_000);

  it('C4에서 B1으로 이어 갔다 돌아와도 중요도 바꿔 보기 시트가 열린다', async () => {
    await openResult('75', true, 'home');
    fireEvent.click(button('더 나은 동네 보기'));
    fireEvent.click(
      await screen.findByRole('button', { name: /신림동/ }, { timeout: 3000 }),
    );
    fireEvent.click(
      await screen.findByRole(
        'button',
        { name: '이 동네에서 집 확인하기' },
        { timeout: 3000 },
      ),
    );
    await screen.findByPlaceholderText('주소나 건물명');
    window.history.back();
    await new Promise((r) => setTimeout(r, 50));
    await screen.findByText('대안 동네 리포트', {}, { timeout: 3000 });
    await screen.findByText(/^\d+점$/, {}, { timeout: 3000 });
    fireEvent.click(button('중요도 바꿔 보기 ›'));
    expect(
      await screen.findByRole('dialog', { name: '중요도 바꿔 보기' }),
    ).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 300));
    expect(
      screen.getByRole('dialog', { name: '중요도 바꿔 보기' }),
    ).toBeInTheDocument();
    expect(screen.getByText('대안 동네 리포트')).toBeInTheDocument();
  }, 10_000);

  it('이 동네에서 집 확인하기 뒤 뒤로 가면 원래 입력을 되살려 다른 추천과 원래 결과로 돌아온다', async () => {
    const { resultScore } = await openResult('75', true);
    const openReport = async (dong: RegExp) => {
      fireEvent.click(
        await screen.findByRole('button', { name: dong }, { timeout: 3000 }),
      );
      fireEvent.click(
        await screen.findByRole(
          'button',
          { name: '이 동네에서 집 확인하기' },
          { timeout: 3000 },
        ),
      );
      expect(
        (
          (await screen.findByPlaceholderText(
            '주소나 건물명',
          )) as HTMLInputElement
        ).value,
      ).toMatch(dong);
    };
    const back = async () => {
      window.history.back();
      await new Promise((r) => setTimeout(r, 50));
    };

    fireEvent.click(button('더 나은 동네 보기'));
    await openReport(/신림동/);

    // 두 번째로 이어 간다: 새 집 결과 → 더 나은 동네 → 리포트 → 새 B1
    fireEvent.change(screen.getByPlaceholderText('주소나 건물명'), {
      target: { value: '봉천' },
    });
    fireEvent.click(
      await screen.findByRole('button', { name: /관악 푸르지오/ }),
    );
    fireEvent.change(screen.getByLabelText('생각하는 보증금'), {
      target: { value: '500' },
    });
    fireEvent.change(screen.getByLabelText('생각하는 월세'), {
      target: { value: '80' },
    });
    fireEvent.click(
      await screen.findByRole('button', { name: '내 기준으로 확인하기' }),
    );
    await screen.findByText(/^\d+점$/, {}, { timeout: 3000 });
    fireEvent.click(button('더 나은 동네 보기'));
    await openReport(/신림동/);

    // 뒤로 가면 두 번째 입력(월세 80)의 리포트, 목록, 결과로 돌아온다
    await back();
    expect(
      await screen.findByText('대안 동네 리포트', {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    await back();
    expect(
      await screen.findByRole('heading', { name: /더 잘 맞는 동네가 있어요/ }),
    ).toBeInTheDocument();
    expect(api.recommended.at(-1)).toMatchObject({ monthlyRent: 80 });

    // 결과에서 휴대폰 뒤로 가기는 나가기 확인이라, ‹로 결과를 거쳐 그 B1까지 간다. 두 번째 입력이 그대로 있다
    const tap = async (name: string) => {
      fireEvent.click(await screen.findByRole('button', { name }));
      await new Promise((r) => setTimeout(r, 50));
    };
    await tap('확인 결과로 돌아가기');
    await tap('입력 화면으로 돌아가기');
    expect(await screen.findByLabelText('생각하는 월세')).toHaveValue('80');

    // 한 칸 더 가면 첫 번째 입력(월세 75)이 되살아나 원래 추천 목록을 다시 볼 수 있다
    await tap('뒤로 가기');
    expect(
      await screen.findByText('대안 동네 리포트', {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    await back();
    expect(
      await screen.findByRole('heading', { name: /더 잘 맞는 동네가 있어요/ }),
    ).toBeInTheDocument();
    // 원래 입력의 목록이라 캐시에서 바로 보여 주고, 현재 점수도 원래 결과 점수다
    expect(screen.getByText(`${resultScore}점`)).toBeInTheDocument();
    expect(api.recommendCalls).toBe(2);
  }, 20_000);

  it('되살린 뒤 앞으로 가면 새 동네에서 넣던 입력을 그대로 되살린다', async () => {
    await openResult('75', true, 'home', '0', '9평');
    fireEvent.click(button('더 나은 동네 보기'));
    fireEvent.click(
      await screen.findByRole('button', { name: /신림동/ }, { timeout: 3000 }),
    );
    fireEvent.click(
      await screen.findByRole(
        'button',
        { name: '이 동네에서 집 확인하기' },
        { timeout: 3000 },
      ),
    );
    expect(await screen.findByLabelText('생각하는 보증금')).toHaveValue('0');
    expect(screen.getByRole('radio', { name: '9평' })).toBeChecked();
    fireEvent.change(screen.getByLabelText('생각하는 월세'), {
      target: { value: '80' },
    });
    const go = async (move: () => void) => {
      move();
      await new Promise((r) => setTimeout(r, 50));
    };

    await go(() => window.history.back());
    expect(
      await screen.findByText('대안 동네 리포트', {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    await go(() => window.history.forward());
    expect(await screen.findByLabelText('생각하는 월세')).toHaveValue('80');
    expect(
      screen.getByText(
        '관악구 신림동에서 집을 찾고 있어요. 실제 집 주소를 선택해 주세요.',
      ),
    ).toBeInTheDocument();

    // 다시 뒤로 가도 원래 입력(월세 75)의 리포트다
    await go(() => window.history.back());
    expect(
      await screen.findByText('대안 동네 리포트', {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(api.evaluated.at(-1)).toMatchObject({ monthlyRent: 75 });
  }, 10_000);

  it('내 기준 조회가 실패하면 비교 중에 멈추지 않고 오류와 다시 시도를 보여 준다', async () => {
    const { client } = await openResult('75');
    api.criteriaFails = true;
    client.removeQueries({ queryKey: ['criteria'] });
    fireEvent.click(button('더 나은 동네 보기'));

    expect(
      await screen.findByText('내 기준을 불러오지 못했어요.'),
    ).toBeInTheDocument();
    expect(api.recommendCalls).toBe(0);

    api.criteriaFails = false;
    fireEvent.click(button('다시 시도'));
    expect(
      await screen.findByRole(
        'heading',
        { name: /더 잘 맞는 동네가 있어요/ },
        { timeout: 3000 },
      ),
    ).toBeInTheDocument();
  });

  it('1분 한도를 넘으면 잠시 뒤 다시 시도하라고 안내한다', async () => {
    await openResult('75');
    api.recommendError = new ApiError(429, 'TOO_MANY_REQUESTS', '');
    fireEvent.click(button('더 나은 동네 보기'));
    expect(
      await screen.findByText(/1분 뒤에 다시 시도해 주세요\./),
    ).toBeInTheDocument();
    expect(button('다시 시도')).toBeInTheDocument();
  });

  it('결과 화면에 오래 머문 뒤 더 나은 동네를 열어도 집 확인을 다시 부르지 않는다', async () => {
    const { client } = await openResult('75');
    client.invalidateQueries({ queryKey: ['criteria'], refetchType: 'none' });
    fireEvent.click(button('더 나은 동네 보기'));
    await screen.findByRole(
      'heading',
      { name: /더 잘 맞는 동네가 있어요/ },
      { timeout: 3000 },
    );
    expect(api.evaluated).toHaveLength(1);
  });

  it('저장된 기준이 없다는 응답이면 비교 중에 멈추지 않고 기준 만들기로 보낸다', async () => {
    const { client } = await openResult('75');
    sessionStorage.removeItem('livehere:mock-criteria');
    client.removeQueries({ queryKey: ['criteria'] });
    fireEvent.click(button('더 나은 동네 보기'));

    expect(
      await screen.findByText('주로 어디로 출근하나요?'),
    ).toBeInTheDocument();
    expect(api.recommendCalls).toBe(0);
  });

  it('조건에 맞는 동네가 없으면 C3N을 보여 준다', async () => {
    await openResult('61');
    fireEvent.click(button('더 나은 동네 보기'));

    expect(
      await screen.findByRole(
        'heading',
        { name: /추천 조건에 맞는 동네를 찾지 못했어요/ },
        { timeout: 3000 },
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText('동네 9곳을 같은 기준으로 비교했어요.'),
    ).toBeInTheDocument();
    expect(button('다른 집 확인하기')).toBeInTheDocument();
    expect(button('기준 바꾸기')).toBeInTheDocument();
  });

  // 이어 간 B1에서 다시 결과까지 보고 나가기(홈 아이콘)를 누르면 동네 추천이 아니라 홈으로 간다
  const exitFromNextResult = async () => {
    fireEvent.change(await screen.findByPlaceholderText('주소나 건물명'), {
      target: { value: '봉천' },
    });
    fireEvent.click(
      await screen.findByRole('button', { name: /관악 푸르지오/ }),
    );
    fireEvent.change(screen.getByLabelText('생각하는 보증금'), {
      target: { value: '500' },
    });
    fireEvent.change(screen.getByLabelText('생각하는 월세'), {
      target: { value: '62' },
    });
    fireEvent.click(
      await screen.findByRole('button', { name: '내 기준으로 확인하기' }),
    );
    await screen.findByText(/^\d+점$/, {}, { timeout: 3000 });
    fireEvent.click(button('홈으로'));
    // 저장하지 않은 결과라 D4로 묻는다
    fireEvent.click(await screen.findByRole('button', { name: '그냥 나가기' }));
    await new Promise((r) => setTimeout(r, 50));
    expect(window.location.pathname).toBe('/');
  };

  it('C3N 다른 집 확인하기로 간 뒤 결과에서 나가면 홈으로 간다', async () => {
    await openResult('61', true);
    fireEvent.click(button('더 나은 동네 보기'));
    fireEvent.click(
      await screen.findByRole(
        'button',
        { name: '다른 집 확인하기' },
        { timeout: 3000 },
      ),
    );
    await exitFromNextResult();
  }, 10_000);

  it('C4 이 동네에서 집 확인하기로 간 뒤 결과에서 나가면 홈으로 간다', async () => {
    await openResult('75', true);
    fireEvent.click(button('더 나은 동네 보기'));
    fireEvent.click(
      await screen.findByRole('button', { name: /신림동/ }, { timeout: 3000 }),
    );
    fireEvent.click(
      await screen.findByRole(
        'button',
        { name: '이 동네에서 집 확인하기' },
        { timeout: 3000 },
      ),
    );
    await exitFromNextResult();
  }, 10_000);

  // 결과를 저장하고 토스트 "보기"로 저장한 집을 연 뒤 뒤로 가면 B1이 아니라 홈으로 간다
  const saveAndOpenSaved = async () => {
    fireEvent.click(button('결과 저장'));
    fireEvent.click(await screen.findByRole('link', { name: '보기' }));
    await screen.findByRole(
      'heading',
      { name: '저장한 집' },
      { timeout: 3000 },
    );
    expect(window.location.pathname).toBe('/saved');

    fireEvent.click(button('뒤로 가기'));
    await new Promise((r) => setTimeout(r, 50));
    expect(window.location.pathname).toBe('/');
  };

  it('저장 뒤 보기로 연 저장한 집에서 뒤로 가면 홈으로 간다', async () => {
    await openResult('61', true, 'home');
    await saveAndOpenSaved();
  }, 10_000);

  it('B1이 첫 기록이어도 저장한 집에서 뒤로 가면 홈으로 간다', async () => {
    await openResult('61', true);
    await saveAndOpenSaved();
  }, 10_000);

  it('저장한 집에서 연 집 확인하기면 보기가 저장한 집을 두 번 쌓지 않는다', async () => {
    await openResult('61', true, 'saved');
    fireEvent.click(button('결과 저장'));
    fireEvent.click(await screen.findByRole('link', { name: '보기' }));
    await screen.findByRole(
      'heading',
      { name: '저장한 집' },
      { timeout: 3000 },
    );
    await new Promise((r) => setTimeout(r, 50));
    expect(window.location.pathname).toBe('/saved');
    expect(window.history.state.idx).toBe(1);
  }, 10_000);

  it('살각이면 추천 버튼을 보여 주지 않는다', async () => {
    api.good = true;
    await openResult('61');

    expect(screen.getByText('살각')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /더 나은 동네/ })).toBeNull();
  });
});
