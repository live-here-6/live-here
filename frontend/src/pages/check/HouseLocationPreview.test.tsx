import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { loadKakaoMaps, type KakaoMaps } from '../../api/kakaoMap.ts';
import HouseLocationPreview from './HouseLocationPreview.tsx';

vi.mock('../../api/kakaoMap.ts', () => ({ loadKakaoMaps: vi.fn() }));
const location = {
  address: '서울특별시 강남구 학동로 426',
  buildingName: '강남구청',
  bdMgtSn: 'test',
  dongName: '삼성동',
  lat: 37.5172,
  lng: 127.0473,
};
let centers: unknown[];
const maps = {
  LatLng: class {
    lat: number;
    lng: number;
    constructor(lat: number, lng: number) {
      this.lat = lat;
      this.lng = lng;
    }
  },
  Map: class {
    constructor(_element: HTMLElement, options: { center: unknown }) {
      centers.push(options.center);
    }
  },
} as unknown as KakaoMaps;
beforeEach(() => {
  centers = [];
  vi.mocked(loadKakaoMaps).mockReset().mockResolvedValue(maps);
});

it('확정된 좌표로 지도를 만들고 새 위치로 바뀌면 갱신한다', async () => {
  const { rerender } = render(
    <HouseLocationPreview location={location} onChange={() => {}} />,
  );
  await waitFor(() =>
    expect(centers).toEqual([{ lat: location.lat, lng: location.lng }]),
  );
  rerender(
    <HouseLocationPreview
      location={{ ...location, lat: 37.5 }}
      onChange={() => {}}
    />,
  );
  await waitFor(() => expect(centers).toHaveLength(2));
  expect(centers[1]).toEqual({ lat: 37.5, lng: location.lng });
});

it('지도 로딩 실패에도 주소를 유지하고 재시도한다', async () => {
  vi.mocked(loadKakaoMaps).mockRejectedValueOnce(new Error('network'));
  const change = vi.fn();
  render(<HouseLocationPreview location={location} onChange={change} />);
  fireEvent.click(await screen.findByRole('button', { name: '다시 시도' }));
  await waitFor(() => expect(centers).toHaveLength(1));
  expect(screen.getByText(location.address)).toBeInTheDocument();
  expect(change).not.toHaveBeenCalled();
});

it('지도에서 찍은 위치를 특정 건물 주소처럼 표시하지 않는다', async () => {
  render(
    <HouseLocationPreview
      location={{ ...location, bdMgtSn: null }}
      onChange={() => {}}
    />,
  );
  expect(screen.getByText('찍은 위치 (삼성동 일대)')).toBeInTheDocument();
  expect(screen.queryByText(location.address)).not.toBeInTheDocument();
  await waitFor(() => expect(centers).toHaveLength(1));
});
