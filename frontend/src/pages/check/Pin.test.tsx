import { ApiError } from '../../api/client.ts';
// 안내 시간은 useAnalysisGuide.test.tsx에서 검증하고, 이 테스트는 화면 기능에 집중한다.
vi.mock('../check/useAnalysisGuide.ts', () => ({
  useAnalysisGuide: () => false,
}));
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Outlet } from 'react-router';
import PinPage from './PinPage.tsx';
import { INITIAL_CHECK_DRAFT } from './checkState.ts';
import App from '../../App.tsx';
import { createQueryClient } from '../../api/queryClient.ts';
import { resetSessionForTest, setAccessToken } from '../../api/session.ts';
import * as address from '../../api/address.ts';
import * as evaluation from '../../api/evaluation.ts';
import * as kakaoMap from '../../api/kakaoMap.ts';
import { loadKakaoMaps, type KakaoMaps } from '../../api/kakaoMap.ts';

// 테스트에서는 카카오 SDK를 불러오지 않고 가짜 지도를 쓴다
vi.mock('../../api/kakaoMap.ts', async (importActual) => ({
  ...(await importActual<typeof kakaoMap>()),
  loadKakaoMaps: vi.fn(),
}));
const loadMaps = vi.mocked(loadKakaoMaps);

// 평가 요청에 무엇이 가는지 본다
vi.mock('../../api/evaluation.ts', async (importActual) => {
  const actual = await importActual<typeof evaluation>();
  return {
    ...actual,
    evaluateHouse: vi.fn(actual.evaluateHouse),
    saveEvaluation: vi.fn(async () => ({})),
  };
});

// 핀 근처 주소 후보 (빈 목록도 흉내 낸다)
vi.mock('../../api/address.ts', async (importActual) => {
  const actual = await importActual<typeof address>();
  return {
    ...actual,
    getAddressCandidates: vi.fn(actual.getAddressCandidates),
    locateHouse: vi.fn(actual.locateHouse),
  };
});

// 가짜 지도의 이벤트. 테스트에서 지도가 움직이는 중(center_changed)과 멈춤(idle)을 따로 일으킨다
let listeners: Record<string, () => void> = {};
// deferSearch면 장소 검색 응답을 여기 쌓아 두고 테스트가 순서를 정해 돌려준다. centers는 지도를 옮긴 자리
let pendingSearches: Record<string, () => void> = {};
let centers: number[] = [];
let initialCenter: number[] = [];
// 카카오 통신 오류를 흉내 낸다. region이면 핀 위치 조회, 검색어에 "오류"가 들어가면 장소 검색이 실패한다
const kakaoError = { region: false };
// 핀이 놓인 시도. 서울 밖이면 정할 수 없다
let pinSido = '서울특별시';

// 지도 가운데가 어디든 봉천동 1-1을 돌려준다. 검색은 "봉천"이 들어가면 동(REGION)
function fakeMaps({ deferSearch = false } = {}): KakaoMaps {
  listeners = {};
  pendingSearches = {};
  centers = [];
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
  let center: LatLng;
  const ok = 'OK';
  return {
    load: (done: () => void) => done(),
    LatLng,
    Map: class {
      constructor(_: HTMLElement, options: { center: LatLng }) {
        center = options.center;
        initialCenter = [center.getLat(), center.getLng()];
      }
      getCenter() {
        return center;
      }
      setCenter(next: LatLng) {
        center = next;
        centers.push(next.getLat());
        listeners.center_changed?.();
        listeners.idle?.();
      }
      setLevel() {}
      relayout() {}
    },
    Circle: class {
      setPosition() {}
      setMap() {}
    },
    event: {
      addListener: (_: unknown, type: string, handler: () => void) => {
        listeners[type] = handler;
      },
    },
    services: {
      Geocoder: class {
        coord2RegionCode(
          _: number,
          __: number,
          done: (r: unknown[], s: string) => void,
        ) {
          if (kakaoError.region) {
            done([], 'ERROR');
            return;
          }
          done(
            [
              {
                region_type: 'B',
                region_1depth_name: pinSido,
                region_2depth_name: '관악구',
                region_3depth_name: '봉천동',
              },
            ],
            ok,
          );
        }
        addressSearch(query: string, done: (r: unknown[], s: string) => void) {
          // "신림"은 다른 동 자리로 보낸다
          const reply = () => {
            if (query.includes('봉천')) {
              done(
                [{ address_type: 'REGION', x: '126.9416', y: '37.4812' }],
                ok,
              );
            } else if (query.includes('신림')) {
              done(
                [{ address_type: 'REGION', x: '126.9296', y: '37.4842' }],
                ok,
              );
            } else if (query.includes('오류')) {
              done([], 'ERROR');
            } else done([], 'ZERO_RESULT');
          };
          if (deferSearch) pendingSearches[query] = reply;
          else reply();
        }
      },
      Places: class {
        keywordSearch(_: string, done: (r: unknown[], s: string) => void) {
          done([], 'ZERO_RESULT');
        }
      },
    },
  } as unknown as KakaoMaps;
}

function renderCheck() {
  sessionStorage.setItem(
    'livehere:mock-criteria',
    JSON.stringify({
      workplace: {
        address: '서울특별시 강남구 강남대로 지하 396',
        buildingName: '강남역',
        bdMgtSn: '1168010100100000001000001',
      },
      buildingType: 'VILLA',
      amenities: [],
      preset: 'BALANCED',
      weights: { price: 55, commute: 45, amenity: 0 },
    }),
  );
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={['/check']}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });

// B1에 "봉천"까지만 적고 지도에서 찍기로 간다
async function openPin() {
  renderCheck();
  await screen.findByRole('radio', { name: '빌라, 원룸 건물', checked: true });
  fireEvent.change(screen.getByPlaceholderText('주소나 건물명'), {
    target: { value: '봉천' },
  });
  fireEvent.click(button('주소를 모르면 지도에서 찍기 ›'));
}

beforeEach(() => {
  setAccessToken('test-token');
  loadMaps.mockReset();
  kakaoError.region = false;
  pinSido = '서울특별시';
  vi.mocked(evaluation.saveEvaluation).mockClear();
});

afterEach(() => {
  resetSessionForTest();
  sessionStorage.clear();
});

// 핀으로 위치를 정하고 결과까지 본다
async function pinAndCheck() {
  await openPin();
  const confirm = await screen.findByRole('button', {
    name: '이 위치로 정하기',
  });
  await vi.waitFor(() => expect(confirm).toBeEnabled());
  fireEvent.click(confirm);
  fireEvent.change(screen.getByLabelText('생각하는 보증금'), {
    target: { value: '1000' },
  });
  fireEvent.change(screen.getByLabelText('생각하는 월세'), {
    target: { value: '61' },
  });
  fireEvent.click(button('내 기준으로 확인하기'));
  await screen.findByText(
    '찍은 위치 기준 (봉천동 일대)',
    {},
    { timeout: 3000 },
  );
}

describe('B1P 위치 찍기', () => {
  it('추천 동네 중심에서 지도를 열되 확정 전에는 실제 집 위치에 넣지 않는다', async () => {
    loadMaps.mockResolvedValue(fakeMaps());
    const update = vi.fn();
    const draft = {
      ...INITIAL_CHECK_DRAFT,
      neighborhood: { name: '관악구 신림동', lat: 37.4842, lng: 126.9296 },
    };
    render(
      <QueryClientProvider client={createQueryClient()}>
        <MemoryRouter initialEntries={['/check/pin']}>
          <Routes>
            <Route element={<Outlet context={{ draft, update }} />}>
              <Route path="/check/pin" element={<PinPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await screen.findByLabelText('지도에서 찾을 곳');
    expect(initialCenter).toEqual([37.4842, 126.9296]);
    expect(update).not.toHaveBeenCalled();
    expect(draft.location).toBeNull();
  });

  it('B1에 적은 검색어로 지도를 옮기고, 동이면 핀이 필요하다고 알려 준다', async () => {
    loadMaps.mockResolvedValue(fakeMaps());
    await openPin();

    expect(
      screen.getByRole('heading', {
        name: '매물이 있는 곳에 핀을 놓아 주세요',
      }),
    ).toBeInTheDocument();
    expect(await screen.findByLabelText('지도에서 찾을 곳')).toHaveValue(
      '봉천',
    );
    expect(
      await screen.findByText('동은 넓어서 핀이 필요해요'),
    ).toBeInTheDocument();
  });

  it('이 위치로 정하면 B1 위치 칸에 들어가고, 결과는 찍은 위치 기준', async () => {
    loadMaps.mockResolvedValue(fakeMaps());
    await openPin();
    const confirm = await screen.findByRole('button', {
      name: '이 위치로 정하기',
    });
    await vi.waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);

    expect(screen.getByPlaceholderText('주소나 건물명')).toHaveValue(
      '봉천동 일대 (지도에서 찍음)',
    );
    fireEvent.change(screen.getByLabelText('생각하는 보증금'), {
      target: { value: '1000' },
    });
    fireEvent.change(screen.getByLabelText('생각하는 월세'), {
      target: { value: '61' },
    });
    fireEvent.click(button('내 기준으로 확인하기'));
    expect(
      await screen.findByText(
        '찍은 위치 기준 (봉천동 일대)',
        {},
        { timeout: 3000 },
      ),
    ).toBeInTheDocument();
    // 핀에는 행안부 주소가 없어 bdMgtSn 없이 좌표로만 평가한다
    expect(evaluation.evaluateHouse).toHaveBeenCalledWith(
      expect.objectContaining({ locationSource: 'PIN', bdMgtSn: null }),
    );
  });

  it('핀으로 평가한 집은 근처 행안부 주소를 골라야 저장된다', async () => {
    loadMaps.mockResolvedValue(fakeMaps());
    await pinAndCheck();

    fireEvent.click(button('결과 저장'));
    const sheet = await screen.findByRole('dialog', {
      name: '저장할 주소 고르기',
    });
    fireEvent.click(
      await within(sheet).findByRole('button', { name: /관악 푸르지오/ }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent('저장했어요.');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // 고른 행안부 주소만 보낸다. 핀 좌표와 카카오 지번은 보내지 않는다
    const body = vi.mocked(evaluation.saveEvaluation).mock.calls.at(-1)![0];
    expect(body).toMatchObject({
      address: '서울특별시 관악구 봉천로 123 (봉천동)',
      buildingName: '관악 푸르지오',
      bdMgtSn: '1162010100117140000000001',
    });
    expect(body).not.toHaveProperty('lat');
  });

  it('주소 후보가 1분 한도에 걸리면 안내하고 다시 시도로 다시 찾는다', async () => {
    loadMaps.mockResolvedValue(fakeMaps());
    vi.mocked(address.getAddressCandidates).mockRejectedValueOnce(
      new ApiError(429, 'TOO_MANY_REQUESTS', ''),
    );
    await pinAndCheck();

    fireEvent.click(button('결과 저장'));
    const sheet = await screen.findByRole('dialog', {
      name: '저장할 주소 고르기',
    });
    expect(await within(sheet).findByRole('alert')).toHaveTextContent(
      '1분 뒤에 다시 시도해 주세요.',
    );
    fireEvent.click(within(sheet).getByRole('button', { name: '다시 시도' }));
    expect(
      await within(sheet).findByRole('button', { name: /관악 푸르지오/ }),
    ).toBeInTheDocument();
  });

  it('핀 근처에 저장할 주소가 없으면 알려 준다', async () => {
    loadMaps.mockResolvedValue(fakeMaps());
    vi.mocked(address.getAddressCandidates).mockResolvedValueOnce([]);
    await pinAndCheck();

    fireEvent.click(button('결과 저장'));
    expect(
      await screen.findByText(/근처에서 저장할 수 있는 주소를 찾지 못했어요/),
    ).toBeInTheDocument();
    expect(evaluation.saveEvaluation).not.toHaveBeenCalled();
    fireEvent.click(button('주소로 다시 검색하기'));
    expect(await screen.findByPlaceholderText('주소나 건물명')).toHaveValue('');
    expect(screen.getByLabelText('생각하는 보증금')).toHaveValue('1000');
    expect(screen.getByLabelText('생각하는 월세')).toHaveValue('61');
    expect(screen.getByRole('slider')).toHaveValue('24');
  });

  it('지도가 움직이는 동안에는 위치를 정할 수 없고, 멈추면 다시 찾는다', async () => {
    loadMaps.mockResolvedValue(fakeMaps());
    await openPin();
    const confirm = await screen.findByRole('button', {
      name: '이 위치로 정하기',
    });
    await vi.waitFor(() => expect(confirm).toBeEnabled());

    act(() => listeners.center_changed?.());
    expect(confirm).toBeDisabled();
    expect(screen.getByText('핀 위치를 확인하고 있어요')).toBeInTheDocument();

    act(() => listeners.idle?.());
    await vi.waitFor(() => expect(confirm).toBeEnabled());
  });

  it('장소를 찾는 동안에는 지금 핀으로 정할 수 없고, 늦게 온 이전 검색은 지도를 옮기지 않는다', async () => {
    loadMaps.mockResolvedValue(fakeMaps({ deferSearch: true }));
    await openPin();
    const confirm = await screen.findByRole('button', {
      name: '이 위치로 정하기',
    });
    // B1 검색어 "봉천"으로 찾는 중
    expect(confirm).toBeDisabled();
    expect(screen.getByText('장소를 찾고 있어요')).toBeInTheDocument();

    // "신림"을 새로 찾고, 그 뒤에 이전 "봉천" 응답이 늦게 온다
    const input = screen.getByLabelText('지도에서 찾을 곳');
    fireEvent.change(input, { target: { value: '신림' } });
    fireEvent.submit(screen.getByRole('search'));
    await act(async () => pendingSearches['신림']!());
    await act(async () => pendingSearches['봉천']!());
    expect(centers).toEqual([37.4842]);
    await vi.waitFor(() => expect(confirm).toBeEnabled());
  });

  it('주소 좌표를 찾는 중에 지도에서 찍으면, 늦게 온 주소 좌표가 핀을 덮지 않는다', async () => {
    loadMaps.mockResolvedValue(fakeMaps());
    let resolveLocate: (
      value: Awaited<ReturnType<typeof address.locateHouse>>,
    ) => void = () => {};
    vi.mocked(address.locateHouse).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveLocate = resolve;
      }),
    );
    renderCheck();
    await screen.findByRole('radio', {
      name: '빌라, 원룸 건물',
      checked: true,
    });
    fireEvent.change(screen.getByPlaceholderText('주소나 건물명'), {
      target: { value: '봉천' },
    });
    fireEvent.click(
      await screen.findByRole('button', { name: /관악 푸르지오/ }),
    );
    fireEvent.click(button('주소를 모르면 지도에서 찍기 ›'));
    const confirm = await screen.findByRole('button', {
      name: '이 위치로 정하기',
    });
    await vi.waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);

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
    expect(screen.getByPlaceholderText('주소나 건물명')).toHaveValue(
      '봉천동 일대 (지도에서 찍음)',
    );
    // 평가도 찍은 핀 기준이다
    fireEvent.change(screen.getByLabelText('생각하는 보증금'), {
      target: { value: '1000' },
    });
    fireEvent.change(screen.getByLabelText('생각하는 월세'), {
      target: { value: '61' },
    });
    fireEvent.click(button('내 기준으로 확인하기'));
    await vi.waitFor(() =>
      expect(evaluation.evaluateHouse).toHaveBeenLastCalledWith(
        expect.objectContaining({ locationSource: 'PIN', bdMgtSn: null }),
      ),
    );
  });

  it('찾는 곳이 없으면 알려 준다', async () => {
    loadMaps.mockResolvedValue(fakeMaps());
    await openPin();
    const input = await screen.findByLabelText('지도에서 찾을 곳');
    fireEvent.change(input, { target: { value: '없는곳' } });
    fireEvent.submit(screen.getByRole('search'));
    expect(await screen.findByText('찾는 곳이 없어요')).toBeInTheDocument();
  });

  it('‹를 누르면 위치를 바꾸지 않고 B1로 돌아간다', async () => {
    loadMaps.mockResolvedValue(fakeMaps());
    await openPin();
    fireEvent.click(button('입력 화면으로 돌아가기'));
    expect(screen.getByPlaceholderText('주소나 건물명')).toHaveValue('');
  });

  it('지도를 불러오지 못하면 다시 시도할 수 있다', async () => {
    loadMaps.mockRejectedValueOnce(new Error('network'));
    loadMaps.mockResolvedValue(fakeMaps());
    await openPin();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '지도를 불러오지 못했어요.',
    );
    expect(button('이 위치로 정하기')).toBeDisabled();
    fireEvent.click(button('다시 시도'));
    expect(
      await screen.findByLabelText('지도에서 찾을 곳'),
    ).toBeInTheDocument();
  });

  it('장소 검색이 실패하면 결과 없음이 아니라 다시 검색하라고 알려 준다', async () => {
    loadMaps.mockResolvedValue(fakeMaps());
    await openPin();
    const input = await screen.findByLabelText('지도에서 찾을 곳');
    fireEvent.change(input, { target: { value: '없는곳' } });
    fireEvent.submit(input);
    expect(await screen.findByText('찾는 곳이 없어요')).toBeInTheDocument();

    fireEvent.change(input, { target: { value: '오류' } });
    fireEvent.submit(input);
    expect(
      await screen.findByText('검색하지 못했어요. 다시 검색해 주세요'),
    ).toBeInTheDocument();
  });

  it('핀 위치 조회가 실패하면 핀을 옮기라고 하지 않고 다시 시도를 보여 준다', async () => {
    kakaoError.region = true;
    loadMaps.mockResolvedValue(fakeMaps());
    await openPin();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('핀 위치를 확인하지 못했어요.');
    expect(screen.queryByText(/핀을 옮겨 주세요/)).not.toBeInTheDocument();
    expect(button('이 위치로 정하기')).toBeDisabled();

    kakaoError.region = false;
    fireEvent.click(within(alert).getByRole('button', { name: '다시 시도' }));
    await vi.waitFor(() => expect(button('이 위치로 정하기')).toBeEnabled());
  });

  it('서울 밖에 핀을 놓으면 정할 수 없고 서울 안으로 옮기라고 알려 준다', async () => {
    pinSido = '경기도';
    loadMaps.mockResolvedValue(fakeMaps());
    await openPin();
    expect(
      await screen.findByText(
        /지금은 서울 집만 확인할 수 있어요.\s+핀을 서울 안으로 옮겨 주세요./,
      ),
    ).toBeInTheDocument();
    const confirm = button('이 위치로 정하기');
    expect(confirm).toHaveAttribute('aria-disabled', 'true');

    // 눌러도 정해지지 않고 안내가 다시 나온다 (다시 흔들린다)
    fireEvent.click(confirm);
    expect(
      screen.getByText(
        /지금은 서울 집만 확인할 수 있어요.\s+핀을 서울 안으로 옮겨 주세요./,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText('매물이 있는 곳에 핀을 놓아 주세요'),
    ).toBeInTheDocument();
  });
});
