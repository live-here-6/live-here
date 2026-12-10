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
import { MemoryRouter } from 'react-router';
import App from '../../App.tsx';
import * as evaluation from '../../api/evaluation.ts';
import * as kakaoMap from '../../api/kakaoMap.ts';
import {
  addressToCoord,
  dealLocation,
  loadKakaoMaps,
  type KakaoMaps,
} from '../../api/kakaoMap.ts';
import { createQueryClient } from '../../api/queryClient.ts';
import { resetSessionForTest, setAccessToken } from '../../api/session.ts';
import NearbyPrices from './NearbyPrices.tsx';

// 테스트에서는 카카오 SDK를 불러오지 않는다. 가짜 지도는 가격표를 지도 칸 안에 그대로 붙인다
vi.mock('../../api/kakaoMap.ts', async (importActual) => ({
  ...(await importActual<typeof kakaoMap>()),
  loadKakaoMaps: vi.fn(),
  addressToCoord: vi.fn(),
  dealLocation: vi.fn(),
}));
const loadMaps = vi.mocked(loadKakaoMaps);
// 거래 주소 → 좌표. 내 집 주소(저장한 집)는 addressToCoord로 찾는다
const geocode = vi.mocked(dealLocation);

// 총평가 API를 몇 번 불렀는지 센다
let apiCalls = 0;
vi.mock('../../api/evaluation.ts', async (importActual) => {
  const actual = await importActual<typeof evaluation>();
  return {
    ...actual,
    evaluateHouse: (check: Parameters<typeof actual.evaluateHouse>[0]) => {
      apiCalls += 1;
      return actual.evaluateHouse(check);
    },
  };
});

// 가짜 지도에서 빈 곳을 누른 것처럼 지도 click 이벤트를 부른다
let tapMap = () => {};
let idleMap = () => {};
let mapLevel = 3;
const overlayCreated = vi.fn();
const boundsSet = vi.fn();
const levelSet = vi.fn();
const pannedBy = vi.fn();

const testCoordinates = new Map<string, number>();
function testCoord(address: string) {
  if (!testCoordinates.has(address))
    testCoordinates.set(address, testCoordinates.size);
  return {
    lat: 37.48 + testCoordinates.get(address)! * 0.001,
    lng: 126.94,
    dongName: '봉천동',
  };
}
function fakeMaps(): KakaoMaps {
  let container: HTMLElement;
  class LatLng {
    private lat: number;
    private lng: number;
    constructor(lat: number, lng: number) {
      this.lat = lat;
      this.lng = lng;
    }
    getLat() {
      return this.lat;
    }
    getLng() {
      return this.lng;
    }
  }
  return {
    load: (done: () => void) => done(),
    LatLng,
    LatLngBounds: class {
      extend() {}
    },
    Map: class {
      constructor(element: HTMLElement) {
        container = element;
      }
      getLevel() {
        return mapLevel;
      }
      setLevel(level: number) {
        levelSet(level);
        idleMap();
      }
      setMaxLevel() {}
      getCenter() {
        return new LatLng(37.48, 126.94);
      }
      getProjection() {
        return {
          containerPointFromCoords: (coord: LatLng) => {
            const i = Math.round((coord.getLat() - 37.48) * 1000);
            return { x: 20 + (i % 4) * 100, y: 20 + Math.floor(i / 4) * 100 };
          },
        };
      }
      relayout() {}
      setCenter() {}
      panTo() {}
      panBy() {
        pannedBy();
      }
      setBounds() {
        boundsSet();
        idleMap();
      }
    },
    Circle: class {
      setMap() {}
    },
    CustomOverlay: class {
      private content: HTMLElement;
      constructor(options: { content: HTMLElement }) {
        this.content = options.content;
        overlayCreated(options);
      }
      setMap(map: unknown) {
        if (map) container.append(this.content);
        else this.content.remove();
      }
      setZIndex(zIndex: number) {
        this.content.dataset.z = String(zIndex);
      }
    },
    event: {
      removeListener() {},
      addListener(_target: unknown, type: string, handler: () => void) {
        if (type === 'click') tapMap = handler;
        if (type === 'idle') idleMap = handler;
      },
    },
  } as unknown as KakaoMaps;
}

beforeEach(() => {
  mapLevel = 3;
  testCoordinates.clear();
  setAccessToken('test-token');
  apiCalls = 0;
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
  loadMaps.mockResolvedValue(fakeMaps());
  // mock 거래 중 봉천동 900-6은 카카오가 찾지 못한다
  geocode.mockImplementation(async (address) =>
    address.endsWith('900-6') ? null : testCoord(address),
  );
  vi.mocked(addressToCoord).mockImplementation(async (address) =>
    testCoord(address),
  );
});

afterEach(() => {
  resetSessionForTest();
  sessionStorage.clear();
  vi.clearAllMocks();
});

const button = (name: string | RegExp) => screen.getByRole('button', { name });

// 보증금 1,000, 월세 61: 월세로 치면 64.8만원 (빌라 전환율 4.6%)
async function openResult(keyword = '봉천', name = /관악 푸르지오/) {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={['/check']}>
        <App />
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
  fireEvent.click(
    await screen.findByRole('button', { name: '내 기준으로 확인하기' }),
  );
  await screen.findByText(/^\d+점$/, {}, { timeout: 3000 });
}

describe('C1 주변 가격', () => {
  it('저장한 집 재평가에서도 지도 목록을 열고 상세로 돌아온다', async () => {
    // 고민각이라 저장한 집 상세에서는 주변 거래 지도가 더 나은 동네 옆 보조 버튼이다
    await evaluation.saveEvaluation({
      address: '서울특별시 관악구 봉천로 123 (봉천동)',
      buildingName: '관악 푸르지오',
      bdMgtSn: '1162010100117140000000001',
      buildingType: 'VILLA',
      deposit: 1000,
      monthlyRent: 61,
      exclusiveArea: 24,
      appliedWeights: { price: 40, commute: 35, amenity: 25 },
      appliedPreset: 'BALANCED',
    });
    const { items } = await evaluation.getSavedEvaluations(0);
    const id = items[0].id;
    try {
      render(
        <QueryClientProvider client={createQueryClient()}>
          <MemoryRouter initialEntries={[`/saved/${id}`]}>
            <App />
          </MemoryRouter>
        </QueryClientProvider>,
      );
      fireEvent.click(
        await screen.findByRole('button', {
          name: '현재 시세로 다시 확인하기',
        }),
      );
      fireEvent.click(
        await screen.findByRole('button', { name: '주변 거래 지도' }),
      );
      await screen.findByRole('button', { name: /363-4 거래 2건$/ });
      fireEvent.click(button('거래 목록 보기'));
      expect(
        within(
          screen.getByRole('region', { name: '주변 거래 목록' }),
        ).getAllByRole('listitem'),
      ).toHaveLength(14);
      fireEvent.click(button('목록 닫기'));
      fireEvent.click(button('결과 화면으로 돌아가기'));
      expect(
        await screen.findByRole('button', { name: '주변 거래 지도' }),
      ).toBeVisible();
    } finally {
      await evaluation.deleteSavedEvaluations([id]);
    }
  });
  it('신규 계약만을 켜면 지도, 목록, 제목이 신규 계약만 쓰고 비교 칸은 그대로다', async () => {
    await openResult();
    fireEvent.click(button('주변 거래 지도 보기'));
    await screen.findByRole('button', { name: /892-30 거래 2건$/ });
    // 필터 버튼과 필터 시트는 없다
    expect(screen.queryByRole('button', { name: /^필터/ })).toBeNull();
    const median = screen.getByText('주변 중간값').nextSibling!.textContent;
    const calls = geocode.mock.calls.length;
    fireEvent.click(button('거래 목록 보기'));
    const toggle = screen.getByRole('checkbox', { name: '신규 계약만' });
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    expect(screen.getByRole('checkbox', { name: '신규 계약만' })).toBeChecked();
    const list = screen.getByRole('region', { name: '주변 거래 목록' });
    for (const row of within(list).getAllByRole('listitem'))
      expect(row).toHaveTextContent('신규');
    // 갱신 계약뿐인 875-3은 지도에서 빠지고, 892-30은 신규 1건만 남는다
    expect(screen.queryByRole('button', { name: /875-3 거래/ })).toBeNull();
    expect(
      screen.getByRole('button', { name: /892-30 거래 1건$/ }),
    ).toBeInTheDocument();
    // 내 집 구분선도 그대로
    expect(within(list).getByRole('separator', { name: '내 집 65만' }));
    fireEvent.click(within(list).getByRole('button', { name: '목록 닫기' }));
    expect(
      screen.getByRole('heading', { name: /^주변 실거래 \d+건 \(.*신규만\)$/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('주변 중간값').nextSibling).toHaveTextContent(
      median!,
    );
    // 건물 목록도 신규 계약만
    fireEvent.click(button(/892-30 거래 1건$/));
    expect(
      within(
        screen.getByRole('region', { name: '주변 거래 목록' }),
      ).getAllByRole('listitem'),
    ).toHaveLength(1);
    expect(geocode).toHaveBeenCalledTimes(calls);
  });

  it('묶음 가격표를 누르면 목록 속 가격표에 위치 표시가 생기고, 테두리는 없다', async () => {
    await openResult();
    fireEvent.click(button('주변 거래 지도 보기'));
    const tag = await screen.findByRole('button', { name: /892-30 거래 2건$/ });
    // 위치 표시가 없을 때는 건수 표시만 있다
    expect(tag.querySelectorAll('span[aria-hidden="true"]')).toHaveLength(1);
    fireEvent.click(tag);
    expect(
      screen.getByRole('region', { name: '주변 거래 목록' }),
    ).toBeInTheDocument();
    expect(tag).toHaveAttribute('aria-pressed', 'true');
    expect(tag.querySelectorAll('span[aria-hidden="true"]')).toHaveLength(2);
    expect(tag).not.toHaveAttribute('data-focus');
  });

  it('여러 건물이 묶인 건수 원은 가격 없이 건수만 보이고, 누르면 확대만 한다', async () => {
    // 892-30과 바로 옆 주소를 같은 화면 자리에 둔다 (좌표는 조금 다르다)
    geocode.mockImplementation(async (address) => {
      if (address.endsWith('900-6')) return null;
      const coord = testCoord(address.endsWith('892-30') ? 'A' : address);
      return address.endsWith('875-3')
        ? { ...testCoord('A'), lng: coord.lng + 0.00005 }
        : coord;
    });
    await openResult();
    fireEvent.click(button('주변 거래 지도 보기'));
    const group = await screen.findByRole('button', {
      name: '여러 건물, 거래 3건',
    });
    expect(group).toHaveTextContent(/^3건$/);
    expect(group).not.toHaveAttribute('data-tone');
    fireEvent.click(group);
    expect(boundsSet).toHaveBeenCalled();
    expect(
      screen.queryByRole('region', { name: '주변 거래 목록' }),
    ).not.toBeInTheDocument();
    expect(button('거래 목록 보기')).toBeVisible();
  });

  it('한 건 목록은 가격 범위 대신 한 값만 보여 주고, 목록에서 고르면 혼자 보일 때까지 확대한다', async () => {
    mapLevel = 5;
    await openResult();
    fireEvent.click(button('주변 거래 지도 보기'));
    fireEvent.click(
      await screen.findByRole('button', { name: /875-3 거래 1건$/ }),
    );
    const list = screen.getByRole('region', { name: '주변 거래 목록' });
    expect(within(list).getByText('환산월세 69만원')).toBeInTheDocument();
    fireEvent.click(within(list).getByRole('button', { name: '목록 닫기' }));
    fireEvent.click(button('거래 목록 보기'));
    fireEvent.click(
      within(screen.getByRole('region', { name: '주변 거래 목록' })).getByRole(
        'button',
        { name: /875-3, .*지도에서 보기$/ },
      ),
    );
    // 가짜 지도는 주소 간격이 100px: 5단계에서 이미 88px보다 멀어 더 확대하지 않는다
    expect(levelSet).not.toHaveBeenCalled();
  });

  it('전체 거래를 하단 목록에서 확인하고 닫아도 지도 조회를 반복하지 않는다', async () => {
    await openResult();
    fireEvent.click(button('주변 거래 지도 보기'));
    const tag = await screen.findByRole('button', { name: /892-30 거래 2건$/ });
    expect(tag.textContent).toMatch(/^\d+만2$/);
    const calls = geocode.mock.calls.length;
    // 요약에는 끌어 올리라는 안내가 있고, 목록이 열리면 사라진다
    expect(screen.getByText('위로 올려 목록 보기')).toBeInTheDocument();
    fireEvent.click(button('거래 목록 보기'));
    expect(screen.queryByText('위로 올려 목록 보기')).toBeNull();
    const list = screen.getByRole('region', { name: '주변 거래 목록' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(14);
    // 지도에 표시할 수 없는 주소도 전체 목록에서는 확인할 수 있다.
    expect(within(list).getByText(/900-6/)).toHaveTextContent(
      '900-6 (지도 위치 없음)',
    );
    // 거래 줄을 누르면 지도가 그 건물로 가고, 그 가격표가 강조된다
    const card = within(list).getAllByRole('button', {
      name: /892-30, .*지도에서 보기$/,
    })[0];
    fireEvent.click(card);
    expect(card).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('button', { name: /892-30 거래 2건$/ }),
    ).toHaveAttribute('data-focus');
    fireEvent.click(within(list).getByRole('button', { name: '목록 닫기' }));
    expect(
      screen.queryByRole('region', { name: '주변 거래 목록' }),
    ).not.toBeInTheDocument();
    expect(button('거래 목록 보기')).toBeVisible();
    expect(geocode).toHaveBeenCalledTimes(calls);
  });

  it('지도 SDK 오류여도 하단에서 전체 거래 목록을 열 수 있다', async () => {
    loadMaps.mockRejectedValueOnce(new Error('SDK 오류'));
    await openResult();
    fireEvent.click(button('주변 거래 지도 보기'));
    await screen.findByRole('alert');
    fireEvent.click(button('거래 목록 보기'));
    expect(
      within(
        screen.getByRole('region', { name: '주변 거래 목록' }),
      ).getAllByRole('listitem'),
    ).toHaveLength(14);
    fireEvent.click(button('거래 목록 닫기'));
    expect(button('거래 목록 보기')).toBeVisible();
  });

  it('결과 화면에서 열면 비교한 거래를 가격표로 보여 주고, 위치를 못 찾은 거래 수를 알려 준다', async () => {
    await openResult();
    fireEvent.click(button('주변 거래 지도 보기'));

    expect(
      await screen.findByRole('heading', {
        name: '주변 실거래 14건 (지도에 13건)',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/반경 500m, 전용 19~29㎡ 빌라, 최근 1년/),
    ).toHaveTextContent('위치 미확인 1건');
    // 주소는 거래마다가 아니라 지번마다 한 번만 찾는다 (14건, 지번 13곳)
    expect(geocode).toHaveBeenCalledTimes(13);

    // 892-30의 최근 거래: 1,000/55 → 58.8만원, 내 집(64.8만원)보다 저렴. 같은 지번 거래가 1건 더 있다
    const tag = await screen.findByRole('button', { name: /892-30 거래 2건$/ });
    expect(tag).toHaveAttribute('data-contract', 'NEW');
    // 875-3 갱신 1,500/63 → 68.75만원, 비쌈
    expect(
      button(/내 집보다 비쌈, 환산월세 중간값 69만원, 봉천동 875-3/),
    ).toHaveAttribute('data-contract', 'RENEWAL');
    // 찾지 못한 900-6은 가격표가 없다
    expect(
      screen.queryByRole('button', { name: /900-6/ }),
    ).not.toBeInTheDocument();
  });

  it('카카오 오류로 못 찾은 위치는 "다시 시도"로 다시 찾는다', async () => {
    // 892-30만 처음 한 번 카카오 오류가 난다
    let failed = false;
    geocode.mockImplementation(async (address) => {
      if (address.endsWith('900-6')) return null;
      if (address.endsWith('892-30') && !failed) {
        failed = true;
        throw new Error('카카오 주소 변환 오류');
      }
      return testCoord(address);
    });
    await openResult();
    fireEvent.click(button('주변 거래 지도 보기'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '일부 거래 위치를 불러오지 못했어요',
    );
    expect(
      screen.queryByRole('button', { name: /892-30 거래 2건$/ }),
    ).not.toBeInTheDocument();

    fireEvent.click(button('다시 시도'));
    expect(
      await screen.findByRole('button', { name: /892-30 거래 2건$/ }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    // 위치가 없는 900-6은 오류가 아니라 다시 찾아도 안 나온다
    expect(
      screen.getByRole('heading', { name: '주변 실거래 14건 (지도에 13건)' }),
    ).toBeInTheDocument();
  });

  it('내 1~3순위 시설까지 도보 시간과 회사까지 출퇴근 시간을 보여 준다', async () => {
    await openResult();
    fireEvent.click(button('주변 거래 지도 보기'));

    // mock 시설: 지하철역 4분, 마트 7분, 공원 13분 / 강남역까지 38분
    expect(
      await screen.findByLabelText('1순위 지하철역 예시, 걸어서 4분'),
    ).toHaveTextContent('1지하철역 4분');
    expect(
      screen.getByLabelText('3순위 공원 예시, 걸어서 13분'),
    ).toBeInTheDocument();
    expect(screen.getByText(/회사.*38분/)).toBeInTheDocument();
  });

  it('가격표를 누르면 하단 목록에 같은 지번 거래를 최근 계약부터 보여 준다', async () => {
    await openResult();
    fireEvent.click(button('주변 거래 지도 보기'));
    fireEvent.click(
      await screen.findByRole('button', { name: /892-30 거래 2건$/ }),
    );

    const detail = screen.getByRole('region', { name: '주변 거래 목록' });
    expect(
      within(detail).getByRole('heading', { name: /892-30, 거래 2건/ }),
    ).toBeVisible();
    // 건물 목록에는 정렬 버튼과 내 집 구분선이 없다
    expect(within(detail).queryByRole('group', { name: '정렬' })).toBeNull();
    expect(within(detail).queryByRole('separator')).toBeNull();
    const deals = within(detail).getAllByRole('listitem');
    expect(deals[0]).toHaveTextContent('보증금 1,000 / 월세 55');
    expect(deals[0]).toHaveTextContent('2026.08 계약, 신규, 3층, 전용 23.1㎡');
    expect(deals[0]).toHaveTextContent(
      '환산 월세 58.8만원, 내 집보다 6만원 낮음',
    );
    expect(deals[1]).toHaveTextContent('2026.03 계약, 갱신, 2층');

    // 지도 빈 곳을 눌러도 보던 목록은 그대로다
    act(() => tapMap());
    expect(
      screen.getByRole('region', { name: '주변 거래 목록' }),
    ).toBeInTheDocument();
  });

  it('지도 빈 곳을 눌러도 요약은 그대로고, 손잡이를 끌어 올리면 목록, 내리면 요약으로 돌아간다', async () => {
    await openResult();
    fireEvent.click(button('주변 거래 지도 보기'));
    await screen.findByRole('heading', { name: /^주변 실거래 14건/ });

    act(() => tapMap());
    expect(
      screen.getByRole('heading', { name: /^주변 실거래 14건/ }),
    ).toBeInTheDocument();

    // 조금만 끌면 그대로다
    const handle = button('거래 목록 보기');
    fireEvent.pointerDown(handle, { clientY: 700 });
    fireEvent.pointerMove(window, { clientY: 680 });
    fireEvent.pointerUp(window, { clientY: 680 });
    fireEvent.click(handle);
    expect(
      screen.queryByRole('region', { name: '주변 거래 목록' }),
    ).not.toBeInTheDocument();

    fireEvent.pointerDown(handle, { clientY: 700 });
    fireEvent.pointerMove(window, { clientY: 600 });
    fireEvent.pointerUp(window, { clientY: 600 });
    const list = screen.getByRole('region', { name: '주변 거래 목록' });
    const heading = within(list).getByRole('heading', {
      name: '반경 내 전체 거래',
    });
    fireEvent.pointerDown(heading, { clientY: 300 });
    fireEvent.pointerMove(window, { clientY: 400 });
    fireEvent.pointerUp(window, { clientY: 400 });
    expect(
      screen.queryByRole('region', { name: '주변 거래 목록' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /^주변 실거래 14건/ }),
    ).toBeInTheDocument();
  });

  it('내 집 가격을 지도와 요약에 보여 주고 주변 중간값과 비교한다', async () => {
    await openResult();
    fireEvent.click(button('주변 거래 지도 보기'));
    // 1,000/61 → 64.8만원
    expect(
      await screen.findByLabelText('내 집, 환산월세 65만원'),
    ).toHaveTextContent('내 집 65만');
    const summary = screen.getByRole('region', { name: /^주변 실거래/ });
    expect(within(summary).getByText('내 집').nextSibling).toHaveTextContent(
      '65만',
    );
    expect(
      within(summary).getByText('주변 중간값').nextSibling,
    ).toHaveTextContent(/^\d+만$/);
    expect(summary).toHaveTextContent(/저렴 \d+건/);
    expect(summary).toHaveTextContent(/비쌈 \d+건/);
  });

  it('전체 거래 목록은 거래 한 줄씩 낮은 가격순, 최신 계약순, 가까운 순으로 정렬한다', async () => {
    await openResult();
    fireEvent.click(button('주변 거래 지도 보기'));
    await screen.findByRole('button', { name: /892-30 거래 2건$/ });
    fireEvent.click(button('거래 목록 보기'));
    const list = screen.getByRole('region', { name: '주변 거래 목록' });
    const rows = () => within(list).getAllByRole('listitem');
    const rents = () =>
      rows().map((row) =>
        Number(/환산 월세 ([\d.]+)만원/.exec(row.textContent!)![1]),
      );
    // 정렬은 지금 기준을 보여 주는 글자 버튼, 누르면 메뉴
    expect(
      within(list).getByRole('button', { name: '정렬: 낮은 가격순' }),
    ).toHaveAttribute('aria-haspopup', 'menu');
    expect(within(list).queryByRole('menu')).toBeNull();
    expect(rents()).toHaveLength(14);
    expect(rents()).toEqual(rents().toSorted((a, b) => a - b));
    // 줄마다 건물 주소가 붙는다
    expect(rows()[0]).toHaveTextContent(/봉천동 \d+-\d+/);
    // 내 집(64.8 → 65만) 자리에 구분선: 위는 싼 거래, 아래는 같거나 비싼 거래
    const line = within(list).getByRole('separator', { name: '내 집 65만' });
    const items = [...line.parentElement!.children];
    const at = items.indexOf(line);
    const rentOf = (el: Element) =>
      Math.round(Number(/환산 월세 ([\d.]+)만원/.exec(el.textContent!)![1]));
    expect(items.slice(0, at).every((el) => rentOf(el) < 65)).toBe(true);
    expect(items.slice(at + 1).every((el) => rentOf(el) >= 65)).toBe(true);
    expect(at).toBeGreaterThan(0);

    fireEvent.click(within(list).getByRole('button', { name: /^정렬:/ }));
    fireEvent.click(
      within(list).getByRole('menuitemradio', { name: '최신 계약순' }),
    );
    expect(within(list).queryByRole('menu')).toBeNull();
    expect(within(list).queryByRole('separator')).not.toBeInTheDocument();
    const dates = rows().map(
      (row) => /(\d{4}\.\d{2}) 계약/.exec(row.textContent!)![1],
    );
    expect(dates).toEqual(dates.toSorted().reverse());

    // 위치를 못 찾은 900-6은 맨 뒤
    fireEvent.click(within(list).getByRole('button', { name: /^정렬:/ }));
    fireEvent.click(
      within(list).getByRole('menuitemradio', { name: '가까운 순' }),
    );
    expect(within(list).queryByRole('menu')).toBeNull();
    expect(
      within(list).getByRole('button', { name: '정렬: 가까운 순' }),
    ).toBeInTheDocument();
    expect(rows().at(-1)).toHaveTextContent('900-6 (지도 위치 없음)');
  });

  it('‹로 결과에 돌아오면 API를 다시 부르지 않고, 바꾼 중요도도 그대로다', async () => {
    await openResult();
    fireEvent.click(button('중요도 바꿔 보기 ›'));
    const sheet = screen.getByRole('dialog', { name: '중요도 바꿔 보기' });
    fireEvent.click(within(sheet).getByRole('tab', { name: '가성비' }));
    fireEvent.click(
      within(sheet).getByRole('button', { name: '이 중요도로 보기' }),
    );
    expect(screen.getByText('66점')).toBeInTheDocument();

    fireEvent.click(button('주변 거래 지도 보기'));
    await screen.findByRole('heading', { name: /^주변 실거래/ });
    fireEvent.click(button('결과 화면으로 돌아가기'));

    expect(screen.getByText('66점')).toBeInTheDocument();
    expect(apiCalls).toBe(1);
  });

  it('시설을 누르면 시트가 시설 정보로 바뀌고, 닫기를 누르면 요약으로 돌아간다 (지도 빈 곳은 그대로)', async () => {
    const place = (
      rank: number,
      placeUrl: string | null,
    ): evaluation.AmenityItem => ({
      rank,
      type: rank === 1 ? 'BOOKSTORE' : 'CAFE',
      nearestWalkMinutes: 4,
      status: 'SATISFIED',
      countWithin500m: 1,
      score: 100,
      placeName: rank === 1 ? '예시문고 예시점' : '예시카페',
      lat: 37.4827,
      lng: 126.94,
      categoryName: rank === 1 ? '도서 > 서점' : null,
      address: rank === 1 ? '예시구 예시로 1' : null,
      placeUrl,
    });
    render(
      <QueryClientProvider client={createQueryClient()}>
        <NearbyPrices
          check={{ lat: 37.48, lng: 126.94, buildingType: 'VILLA' }}
          price={{
            priceScore: 50,
            medianConvertedRent: 60,
            inputConvertedRent: 65,
            diffRate: 0,
            dealCount: 1,
            radiusMeters: 500,
            areaMin: 0,
            areaMax: 0,
            deals: [
              {
                address: '서울특별시 관악구 봉천동 1-1',
                buildingName: null,
                floor: 2,
                exclusiveArea: 24,
                contractType: 'NEW',
                deposit: 1000,
                monthlyRent: 60,
                convertedRent: 60,
                contractDate: '2026-10-01',
              },
            ],
          }}
          places={[place(1, 'https://place.map.kakao.com/123'), place(2, null)]}
          onBack={() => {}}
        />
      </QueryClientProvider>,
    );
    // 목록이 열려 있어도 시설을 누르면 목록 대신 시설 정보
    fireEvent.click(
      await screen.findByRole('button', { name: '거래 목록 보기' }),
    );
    const label = screen.getByRole('button', {
      name: '1순위 예시문고 예시점, 걸어서 4분',
    });
    fireEvent.click(label);
    expect(screen.queryByRole('region', { name: '주변 거래 목록' })).toBeNull();
    expect(label).toHaveAttribute('aria-pressed', 'true');
    const info = screen.getByRole('region', { name: '예시문고 예시점' });
    expect(info).toHaveTextContent('1순위 서점');
    expect(info).toHaveTextContent('도서 > 서점');
    // 37.48 → 37.4827: 약 300m
    expect(info).toHaveTextContent('예시구 예시로 1, 걸어서 4분 (300m)');
    const link = within(info).getByRole('link', {
      name: '카카오맵에서 자세히 보기 >',
    });
    expect(link).toHaveAttribute('href', 'https://place.map.kakao.com/123');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toContain('noopener');

    // 링크가 없으면 버튼을 숨기고, 업종이 없으면 그 줄도 없다
    fireEvent.click(
      screen.getByRole('button', { name: '2순위 예시카페, 걸어서 4분' }),
    );
    const second = screen.getByRole('region', { name: '예시카페' });
    // 고른 2순위 이름표가 1순위보다 위에 온다 (점 25, 내 집 30보다는 아래)
    const secondLabel = screen.getByRole('button', {
      name: '2순위 예시카페, 걸어서 4분',
    });
    expect(Number(secondLabel.dataset.z)).toBeGreaterThan(19);
    expect(Number(secondLabel.dataset.z)).toBeLessThan(25);
    expect(label.dataset.z).toBe('19');
    expect(within(second).queryByRole('link')).toBeNull();
    expect(label).toHaveAttribute('aria-pressed', 'false');

    // 가짜 지도에서는 이름표가 늘 가장자리라 고르면 시트 모션 뒤 지도를 옮긴다
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)));
    expect(pannedBy).toHaveBeenCalledTimes(1);

    // 모션이 끝나기 전에 닫으면 지도는 움직이지 않는다 (PR #263 리뷰)
    fireEvent.click(label);
    fireEvent.click(
      within(screen.getByRole('region', { name: '예시문고 예시점' })).getByRole(
        'button',
        { name: '닫기' },
      ),
    );
    expect(screen.getByRole('region', { name: /^주변 실거래/ })).toBeVisible();
    // X로 닫으면 방금 고른 알약으로 포커스가 돌아온다
    expect(label).toHaveFocus();
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)));
    expect(pannedBy).toHaveBeenCalledTimes(1);

    // ‹도 화면을 떠나지 않고 시설 정보부터 닫는다
    fireEvent.click(label);
    fireEvent.click(button('시설 정보 닫기'));
    expect(screen.getByRole('region', { name: /^주변 실거래/ })).toBeVisible();
    expect(button('결과 화면으로 돌아가기')).toBeInTheDocument();

    // 지도 빈 곳을 눌러도 시설 정보는 닫히지 않는다 (닫기는 X, 아래로 끌기, ‹)
    fireEvent.click(label);
    act(() => tapMap());
    expect(
      screen.getByRole('region', { name: '예시문고 예시점' }),
    ).toBeVisible();
    expect(label).toHaveAttribute('aria-pressed', 'true');

    // 시트를 아래로 끌면 요약으로, 위로 끌면 목록으로
    const drag = (from: number, to: number) => {
      const top = screen
        .getByRole('region', { name: '예시문고 예시점' })
        .querySelector('[data-sheet-drag]')!;
      fireEvent.pointerDown(top, { clientY: from });
      fireEvent.pointerMove(window, { clientY: to });
      fireEvent.pointerUp(window, { clientY: to });
    };
    fireEvent.click(label);
    drag(600, 700);
    expect(screen.getByRole('region', { name: /^주변 실거래/ })).toBeVisible();
    expect(label).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(label);
    drag(700, 600);
    expect(
      screen.getByRole('region', { name: '주변 거래 목록' }),
    ).toBeInTheDocument();
    expect(label).toHaveAttribute('aria-pressed', 'false');
    // "생활시설"을 끄면 이름표, 점, 점선이 숨고 열린 시설 정보도 닫힌다
    fireEvent.click(label);
    const toggle = screen.getByRole('button', { name: '생활시설' });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('region', { name: /^주변 실거래/ })).toBeVisible();
    await waitFor(() => expect(label).toHaveAttribute('data-off'));
    fireEvent.click(toggle);
    await waitFor(() => expect(label).not.toHaveAttribute('data-off'));
  });

  it('거래가 0건이면 손잡이와 목록 안내가 없다', () => {
    render(
      <QueryClientProvider client={createQueryClient()}>
        <NearbyPrices
          check={{ lat: 37.48, lng: 126.94, buildingType: 'VILLA' }}
          price={{
            priceScore: 50,
            medianConvertedRent: 0,
            inputConvertedRent: 65,
            diffRate: 0,
            dealCount: 0,
            radiusMeters: 500,
            areaMin: 0,
            areaMax: 0,
            deals: [],
          }}
          onBack={() => {}}
        />
      </QueryClientProvider>,
    );
    expect(screen.queryByRole('button', { name: '거래 목록 보기' })).toBeNull();
    expect(screen.queryByText('위로 올려 목록 보기')).toBeNull();
  });

  it('1km로 넓혔으면 안내를 보여 준다 (C1R)', async () => {
    await openResult('역삼', /역삼 오피스텔/);
    fireEvent.click(button('주변 거래 지도 보기'));

    const info = await screen.findByRole('region', { name: /^주변 실거래/ });
    expect(
      within(info).getByText(
        /^500m 안 거래가 적어 1km까지 넓혔어요\. 반경 1km,/,
      ),
    ).toBeInTheDocument();
  });

  it('지도를 불러오지 못하면 다시 시도할 수 있다', async () => {
    loadMaps.mockRejectedValueOnce(new Error('SDK 오류'));
    await openResult();
    fireEvent.click(button('주변 거래 지도 보기'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '지도를 불러오지 못했어요.',
    );
    // 지도가 없어도 거래 수와 범위는 보여 준다
    expect(
      screen.getByRole('heading', { name: '주변 실거래 14건' }),
    ).toBeInTheDocument();

    fireEvent.click(button('다시 시도'));
    expect(
      await screen.findByRole('button', { name: /892-30 거래 2건$/ }),
    ).toBeInTheDocument();
  });
});
