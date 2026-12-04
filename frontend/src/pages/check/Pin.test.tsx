import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import App from '../../App.tsx';
import { createQueryClient } from '../../api/queryClient.ts';
import { resetSessionForTest, setAccessToken } from '../../api/session.ts';
import * as kakaoMap from '../../api/kakaoMap.ts';
import { loadKakaoMaps, type KakaoMaps } from '../../api/kakaoMap.ts';

// 테스트에서는 카카오 SDK를 불러오지 않고 가짜 지도를 쓴다
vi.mock('../../api/kakaoMap.ts', async (importActual) => ({
  ...(await importActual<typeof kakaoMap>()),
  loadKakaoMaps: vi.fn(),
}));
const loadMaps = vi.mocked(loadKakaoMaps);

// 가짜 지도의 이벤트. 테스트에서 지도가 움직이는 중(center_changed)과 멈춤(idle)을 따로 일으킨다
let listeners: Record<string, () => void> = {};

// 지도 가운데가 어디든 봉천동 1-1을 돌려준다. 검색은 "봉천"이 들어가면 동(REGION)
function fakeMaps(): KakaoMaps {
  listeners = {};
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
      }
      getCenter() {
        return center;
      }
      setCenter(next: LatLng) {
        center = next;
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
          done(
            [
              {
                region_type: 'B',
                region_1depth_name: '서울특별시',
                region_2depth_name: '관악구',
                region_3depth_name: '봉천동',
              },
            ],
            ok,
          );
        }
        coord2Address(
          _: number,
          __: number,
          done: (r: unknown[], s: string) => void,
        ) {
          done(
            [
              {
                address: {
                  address_name: '서울 관악구 봉천동 1-1',
                  region_3depth_name: '봉천동',
                  main_address_no: '1',
                  sub_address_no: '1',
                },
              },
            ],
            ok,
          );
        }
        addressSearch(query: string, done: (r: unknown[], s: string) => void) {
          if (query.includes('봉천')) {
            done([{ address_type: 'REGION', x: '126.9416', y: '37.4812' }], ok);
          } else done([], 'ZERO_RESULT');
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
});

afterEach(() => {
  resetSessionForTest();
  sessionStorage.clear();
});

describe('B1P 위치 찍기', () => {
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
});
