import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import App from '../../App.tsx';
import { saveCriteria } from '../../api/criteria.ts';
import { createQueryClient } from '../../api/queryClient.ts';

vi.mock('../../api/criteria.ts', () => ({
  saveCriteria: vi.fn(() => Promise.resolve()),
}));

function renderAt(path: string) {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }));

// A1에서 강남구청역을 고르고 A2에서 오피스텔을 골라 A3까지 간다
async function goToAmenities() {
  renderAt('/onboarding');
  fireEvent.change(screen.getByLabelText('회사 위치 검색'), {
    target: { value: '강남구청' },
  });
  fireEvent.click(await screen.findByRole('button', { name: /강남구청역/ }));
  expect(screen.getByText('선택한 위치')).toBeInTheDocument();
  expect(screen.getByText('강남구청역 7호선')).toBeInTheDocument();
  click('이 위치로 다음');

  expect(screen.getByRole('button', { name: '다음' })).toBeDisabled();
  fireEvent.click(screen.getByRole('radio', { name: '오피스텔' }));
  click('다음');
  expect(
    screen.getByRole('heading', { name: '집 근처에 꼭 필요한 곳은?' }),
  ).toBeInTheDocument();
}

afterEach(() => {
  vi.mocked(saveCriteria).mockClear();
});

describe('온보딩', () => {
  it('A1~A4를 거쳐 나의 기준을 한 번 저장하고 홈으로 간다', async () => {
    await goToAmenities();

    click('지하철역');
    click('마트');
    expect(
      screen.getByText('2개 선택, 선택한 순서가 우선순위예요'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('도보 10분 이내면 충족, 반영 60%'),
    ).toBeInTheDocument();
    click('선택 완료');

    fireEvent.click(screen.getByRole('tab', { name: '가성비' }));
    expect(screen.getByRole('tab', { name: '가성비' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByText('60%')).toBeInTheDocument();
    click('이 기준으로 시작하기');

    await waitFor(() => expect(saveCriteria).toHaveBeenCalledTimes(1));
    expect(vi.mocked(saveCriteria).mock.calls[0][0]).toEqual({
      workplace: { name: '강남구청역 7호선', lat: 37.5172, lng: 127.0413 },
      buildingType: 'OFFICETEL',
      amenities: ['SUBWAY', 'MART'],
      preset: 'VALUE',
      weights: { price: 60, commute: 25, amenity: 15 },
    });
    expect(
      await screen.findByRole('heading', { name: '여기살각' }),
    ).toBeInTheDocument();
  });

  it('시설을 건너뛰면 생활 시설 0%, 가격과 출퇴근만 조정한다 (A4S)', async () => {
    await goToAmenities();
    click('건너뛰기 (생활 시설 없이 평가)');

    expect(screen.getByText('생활 시설 0%')).toBeInTheDocument();
    expect(screen.getByText('55%')).toBeInTheDocument();
    expect(screen.getByText('45%')).toBeInTheDocument();
    expect(screen.queryByLabelText('생활 시설')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('가격'), {
      target: { value: '70' },
    });
    expect(screen.getByText('30%')).toBeInTheDocument();
    expect(screen.getByText('합계 100%')).toBeInTheDocument();

    click('이 기준으로 시작하기');
    await waitFor(() => expect(saveCriteria).toHaveBeenCalledTimes(1));
    expect(vi.mocked(saveCriteria).mock.calls[0][0]).toMatchObject({
      amenities: [],
      preset: 'CUSTOM',
      weights: { price: 70, commute: 30, amenity: 0 },
    });
  });

  it('검색 결과가 없으면 안내를 보여 준다 (A1E)', async () => {
    renderAt('/onboarding/workplace');
    fireEvent.change(screen.getByLabelText('회사 위치 검색'), {
      target: { value: '없는회사' },
    });
    expect(
      await screen.findByText("'없는회사' 검색 결과가 없어요"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '이 위치로 다음' }),
    ).toBeDisabled();
  });

  it('앞 단계 입력 없이 들어오면 첫 단계로 돌려보낸다', () => {
    renderAt('/onboarding/weights');
    expect(
      screen.getByRole('heading', { name: '주로 어디로 출근하나요?' }),
    ).toBeInTheDocument();
  });
});
