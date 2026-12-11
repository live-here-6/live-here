import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import App from '../../App.tsx';
import { ApiError } from '../../api/client.ts';
import { locateWorkplace } from '../../api/address.ts';
import { saveCriteria } from '../../api/criteria.ts';
import { searchPlaces } from '../../api/places.ts';
import { createQueryClient } from '../../api/queryClient.ts';
import { resetSessionForTest, setAccessToken } from '../../api/session.ts';
import {
  MOCK_HAS_CRITERIA_KEY,
  MOCK_TERMS_AGREED_KEY,
} from '../../api/mock.ts';

vi.mock('../../api/criteria.ts', () => ({
  saveCriteria: vi.fn(() => Promise.resolve()),
  getCriteria: vi.fn(() => Promise.resolve(null)),
}));

// 기본은 mock 검색, 실패 테스트에서만 바꾼다
vi.mock('../../api/places.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/places.ts')>();
  return { searchPlaces: vi.fn(actual.searchPlaces) };
});

// 기본은 mock (고른 주소 그대로), 위치를 못 찾는 테스트에서만 바꾼다
vi.mock('../../api/address.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/address.ts')>();
  return { ...actual, locateWorkplace: vi.fn(actual.locateWorkplace) };
});

function Path() {
  return <output data-testid="path">{useLocation().pathname}</output>;
}

// entries: 앞에 쌓인 방문 기록. 마지막이 path다
function renderAt(path: string, before: string[] = []) {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter
        initialEntries={[...before, path]}
        initialIndex={before.length}
      >
        <App />
        <Path />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }));

// A1에서 강남파이낸스센터를 고르고 A2에서 오피스텔을 골라 A3까지 간다
async function goToAmenities(before: string[] = []) {
  renderAt('/onboarding', before);
  fireEvent.change(screen.getByLabelText('회사 위치 검색'), {
    target: { value: '테헤란로 152' },
  });
  // 목록에서 고르면 검색을 접고 고른 곳을 보여 준다. '다음'으로 A2로 넘어간다
  fireEvent.click(
    await screen.findByRole('button', { name: /강남파이낸스센터/ }),
  );
  expect(
    (await screen.findByText('선택한 위치')).nextSibling,
  ).toHaveTextContent('강남파이낸스센터');
  click('다음');

  expect(screen.getByRole('button', { name: '다음' })).toBeDisabled();
  fireEvent.click(screen.getByRole('radio', { name: '오피스텔' }));
  click('다음');
  expect(
    screen.getByRole('heading', { name: '집 근처에 꼭 필요한 곳은?' }),
  ).toBeInTheDocument();
}

// 온보딩은 로그인이 필요한 화면이라 로그인한 상태로 시작한다
beforeEach(() => {
  setAccessToken('test-token');
});

afterEach(() => {
  vi.mocked(saveCriteria).mockClear();
  resetSessionForTest();
  sessionStorage.clear();
});

describe('온보딩', () => {
  it('온보딩을 완료하면 기준을 한 번 저장하고 홈으로 간다', async () => {
    await goToAmenities(['/']);

    click('지하철역');
    click('마트');
    // 칩 이름은 짧게, 함께 찾는 범위는 고른 시설 카드에 한 줄로 보여 준다
    expect(screen.getByText('체인 슈퍼 포함')).toBeInTheDocument();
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
    vi.mocked(saveCriteria).mockImplementationOnce(async () => {
      sessionStorage.setItem(MOCK_HAS_CRITERIA_KEY, '1');
      sessionStorage.setItem(MOCK_TERMS_AGREED_KEY, '1');
    });
    click('이 기준으로 시작하기');

    await waitFor(() => expect(saveCriteria).toHaveBeenCalledTimes(1));
    expect(vi.mocked(saveCriteria).mock.calls[0][0]).toEqual({
      workplace: {
        address: '서울특별시 강남구 테헤란로 152 (역삼동)',
        buildingName: '강남파이낸스센터',
        bdMgtSn: '1168010100107370000000001',
      },
      buildingType: 'OFFICETEL',
      amenities: ['SUBWAY', 'MART'],
      preset: 'VALUE',
      weights: { price: 60, commute: 25, amenity: 15 },
    });
    // 저장 후 홈에서 집 확인하기를 시작할 수 있다.
    expect(
      await screen.findByRole('link', { name: /집 확인하기/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: '마이페이지' }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByTestId('path')).toHaveTextContent(/^\/$/),
    );
  });

  it('시설을 건너뛰면 생활 시설 0%, 가격과 출퇴근을 직접 맞춰 합계 100이어야 시작할 수 있다 (A4S)', async () => {
    await goToAmenities();
    click('건너뛰기 (생활 시설 없이 평가)');

    expect(screen.getByText('생활 시설 0%')).toBeInTheDocument();
    expect(screen.getByText('55%')).toBeInTheDocument();
    expect(screen.getByText('45%')).toBeInTheDocument();
    expect(screen.queryByLabelText('생활 시설')).not.toBeInTheDocument();
    // 시설이 없으니 생활형 프리셋은 고를 수 없다
    expect(
      screen.queryByRole('tab', { name: '생활형' }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole('tab')).toHaveLength(3);
    expect(
      screen.queryByText('합계를 100%로 맞춰 주세요'),
    ).not.toBeInTheDocument();

    // 가격만 올리면 출퇴근은 그대로라 합계가 넘치고, 시작 버튼이 잠긴다
    fireEvent.change(screen.getByLabelText('가격'), {
      target: { value: '70' },
    });
    expect(screen.getByText('45%')).toBeInTheDocument();
    expect(screen.getByText('합계 115%')).toBeInTheDocument();
    expect(screen.getByText('15% 줄여 주세요')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '이 기준으로 시작하기' }),
    ).toBeDisabled();
    expect(screen.getByText('합계를 100%로 맞춰 주세요')).toBeInTheDocument();

    // 너무 줄이면 모자란 만큼 안내하고, 100%를 맞추면 다시 열린다
    fireEvent.change(screen.getByLabelText('출퇴근'), {
      target: { value: '20' },
    });
    expect(screen.getByText('10% 더 나눠 주세요')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('출퇴근'), {
      target: { value: '30' },
    });
    expect(screen.getByText('합계 100%')).toBeInTheDocument();
    expect(
      screen.queryByText('합계를 100%로 맞춰 주세요'),
    ).not.toBeInTheDocument();

    click('이 기준으로 시작하기');
    await waitFor(() => expect(saveCriteria).toHaveBeenCalledTimes(1));
    expect(vi.mocked(saveCriteria).mock.calls[0][0]).toMatchObject({
      amenities: [],
      preset: 'CUSTOM',
      weights: { price: 70, commute: 30, amenity: 0 },
    });
  });

  it('회사 주소 입력 오류로 저장이 거절되면 A1로 돌아가는 길을 보여 준다', async () => {
    vi.mocked(saveCriteria).mockRejectedValueOnce(
      new ApiError(400, 'INVALID_INPUT', '입력값을 확인해 주세요.', [
        { field: 'workplace.bdMgtSn', reason: '올바르지 않은 값이에요.' },
      ]),
    );
    await goToAmenities();
    click('건너뛰기 (생활 시설 없이 평가)');
    click('이 기준으로 시작하기');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '입력값을 확인해 주세요.',
    );
    fireEvent.click(
      screen.getByRole('link', { name: /회사 위치 다시 고르기/ }),
    );
    expect(screen.getByLabelText('회사 위치 검색')).toBeInTheDocument();
  });

  it('생활형을 골랐다가 시설을 건너뛰면 균형형으로 돌아간다', async () => {
    await goToAmenities();
    click('지하철역');
    click('선택 완료');
    fireEvent.click(screen.getByRole('tab', { name: '생활형' }));

    click('뒤로 가기');
    click('건너뛰기 (생활 시설 없이 평가)');

    expect(screen.getByRole('tab', { name: '균형형' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByText('55%')).toBeInTheDocument();
    expect(screen.getByText('45%')).toBeInTheDocument();
  });

  it('검색 결과가 없으면 안내를 보여 준다 (A1E)', async () => {
    renderAt('/onboarding/workplace');
    fireEvent.change(screen.getByLabelText('회사 위치 검색'), {
      target: { value: '없는회사' },
    });
    expect(
      await screen.findByText("'없는회사' 검색 결과가 없어요"),
    ).toBeInTheDocument();
    // 고른 곳이 없으면 넘어갈 버튼도 없다
    expect(
      screen.queryByRole('button', { name: '다음' }),
    ).not.toBeInTheDocument();
  });

  it('고른 회사 주소의 위치를 못 찾으면 안내하고 고르지 않는다', async () => {
    vi.mocked(locateWorkplace).mockResolvedValueOnce(null);
    renderAt('/onboarding/workplace');
    fireEvent.change(screen.getByLabelText('회사 위치 검색'), {
      target: { value: '테헤란로' },
    });
    fireEvent.click(
      await screen.findByRole('button', { name: /강남파이낸스센터/ }),
    );
    expect(
      await screen.findByText(
        '이 주소의 위치를 찾지 못했어요. 다른 주소로 찾아 주세요.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText('선택한 위치')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '다음' }),
    ).not.toBeInTheDocument();
  });

  it('위치 확인이 실패하면 다시 고르라고 안내한다', async () => {
    vi.mocked(locateWorkplace).mockRejectedValueOnce(new Error('kakao'));
    renderAt('/onboarding/workplace');
    fireEvent.change(screen.getByLabelText('회사 위치 검색'), {
      target: { value: '테헤란로' },
    });
    fireEvent.click(
      await screen.findByRole('button', { name: /강남파이낸스센터/ }),
    );
    expect(
      await screen.findByText(
        '위치를 확인하지 못했어요. 잠시 후 다시 골라 주세요.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '다음' }),
    ).not.toBeInTheDocument();
  });

  it('검색 API가 실패하면 결과 없음이 아니라 오류 안내를 보여 준다', async () => {
    // 5xx는 한 번 다시 부르므로 두 번 실패시킨다
    vi.mocked(searchPlaces)
      .mockRejectedValueOnce(new Error('500'))
      .mockRejectedValueOnce(new Error('500'));
    renderAt('/onboarding/workplace');
    fireEvent.change(screen.getByLabelText('회사 위치 검색'), {
      target: { value: '테헤란로' },
    });
    expect(
      await screen.findByText('검색하지 못했어요', {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/검색 결과가 없어요/)).not.toBeInTheDocument();
  });

  it('앞 단계 입력 없이 들어오면 첫 단계로 돌려보낸다', () => {
    renderAt('/onboarding/weights');
    expect(
      screen.getByRole('heading', { name: '주로 어디로 출근하나요?' }),
    ).toBeInTheDocument();
  });
});
