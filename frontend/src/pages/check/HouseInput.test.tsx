import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import App from '../../App.tsx';
import { createQueryClient } from '../../api/queryClient.ts';
import { resetSessionForTest, setAccessToken } from '../../api/session.ts';
import {
  missingFields,
  toCheckRequest,
  INITIAL_CHECK_DRAFT,
} from './checkState.ts';

function renderCheck() {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={['/check']}>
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
      workplace: { name: '강남역 2호선', lat: 37.4979, lng: 127.0276 },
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
  fireEvent.click(await screen.findByRole('button', { name: /봉천동 123-45/ }));
}

beforeEach(() => {
  setAccessToken('test-token');
});

afterEach(() => {
  resetSessionForTest();
  sessionStorage.clear();
});

describe('B1 집 확인하기', () => {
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

    expect(screen.getByLabelText('생각하는 보증금')).toHaveValue('1,000');
    expect(
      screen.getByRole('heading', { name: '월세로 치면 65만원' }),
    ).toBeInTheDocument();
    expect(screen.getByText('전용 19~29㎡ 집과 비교해요')).toBeInTheDocument();

    fireEvent.click(button('내 기준으로 확인하기'));
    expect(
      screen.getByRole('heading', { name: '봉천동 123-45 조건을 살펴볼게요' }),
    ).toBeInTheDocument();
  });

  it('잘 모르겠어요를 누르면 크기 구간을 고른다 (B1S)', async () => {
    renderCheck();
    fireEvent.click(
      await screen.findByRole('button', { name: '잘 모르겠어요 ›' }),
    );

    expect(
      screen.getByRole('radio', { name: /작은 원룸/, checked: true }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: /보통 크기/ }));
    expect(
      screen.getByText('보통 크기(20~33㎡) 전체와 비교해요'),
    ).toBeInTheDocument();

    fireEvent.click(button('면적 입력하기 ›'));
    expect(screen.getByText('전용 19~29㎡ 집과 비교해요')).toBeInTheDocument();
  });

  it('평으로 바꾸면 면적을 평으로 보여 준다', async () => {
    renderCheck();
    fireEvent.click(await screen.findByRole('radio', { name: '평' }));
    expect(button('전용면적 7.3평, 눌러서 직접 입력')).toBeInTheDocument();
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

describe('넘기는 값 (가격 비교 API 요청)', () => {
  const location = {
    id: 'x',
    source: 'ADDRESS' as const,
    name: '봉천동 123-45',
    detail: '',
    placeName: '봉천동 123-45',
    dongName: '봉천동',
    lat: 37.4812,
    lng: 126.9416,
  };

  it('빈 칸을 센다', () => {
    expect(missingFields(INITIAL_CHECK_DRAFT)).toEqual([
      'location',
      'deposit',
      'monthlyRent',
    ]);
  });

  it('면적을 넣었으면 exclusiveArea, 구간을 골랐으면 areaBand만 보낸다', () => {
    const draft = {
      ...INITIAL_CHECK_DRAFT,
      location,
      deposit: 1000,
      monthlyRent: 60,
    };
    expect(toCheckRequest(draft, 'VILLA')).toEqual({
      lat: 37.4812,
      lng: 126.9416,
      locationSource: 'ADDRESS',
      placeName: '봉천동 123-45',
      dongName: '봉천동',
      buildingType: 'VILLA',
      deposit: 1000,
      monthlyRent: 60,
      exclusiveArea: 24,
      areaBand: null,
    });
    expect(
      toCheckRequest(
        { ...draft, areaMode: 'BAND', areaBand: 'LARGE' },
        'VILLA',
      ),
    ).toMatchObject({ exclusiveArea: null, areaBand: 'LARGE' });
  });
});
