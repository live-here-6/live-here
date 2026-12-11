import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import App from '../App.tsx';
import * as auth from '../api/auth.ts';
import * as evaluation from '../api/evaluation.ts';
import { MOCK_HAS_CRITERIA_KEY, MOCK_TERMS_AGREED_KEY } from '../api/mock.ts';
import { createQueryClient } from '../api/queryClient.ts';
import { resetSessionForTest, setAccessToken } from '../api/session.ts';

// 저장한 집 목록 실패를 흉내 낸다. 나머지는 mock API를 그대로 쓴다
const fail = { list: false, me: false };
vi.mock('../api/auth.ts', async (importActual) => {
  const actual = await importActual<typeof auth>();
  return {
    ...actual,
    getMe: () =>
      fail.me ? Promise.reject(new Error('연결 실패')) : actual.getMe(),
  };
});
vi.mock('../api/evaluation.ts', async (importActual) => {
  const actual = await importActual<typeof evaluation>();
  return {
    ...actual,
    getSavedEvaluations: (page: number) =>
      fail.list
        ? Promise.reject(new Error('연결 실패'))
        : actual.getSavedEvaluations(page),
  };
});

// 보증금만 바꿔 서로 다른 집으로 저장한다
async function seed(count: number) {
  for (let index = 0; index < count; index += 1) {
    await evaluation.saveEvaluation({
      address: '서울특별시 관악구 봉천로 123 (봉천동)',
      buildingName: '관악 푸르지오',
      bdMgtSn: '1162010100117140000000001',
      buildingType: 'VILLA',
      deposit: 1000 + index,
      monthlyRent: 61,
      exclusiveArea: 24,
      appliedWeights: { price: 40, commute: 35, amenity: 25 },
      appliedPreset: 'BALANCED',
    });
  }
}

function renderHome() {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const link = (name: string | RegExp) => screen.getByRole('link', { name });

beforeEach(() => {
  sessionStorage.setItem(MOCK_TERMS_AGREED_KEY, '1');
  setAccessToken('test-token');
  fail.list = false;
  fail.me = false;
});

afterEach(async () => {
  fail.list = false;
  for (;;) {
    const { items } = await evaluation.getSavedEvaluations(0);
    if (items.length === 0) break;
    await evaluation.deleteSavedEvaluations(items.map((item) => item.id));
  }
  resetSessionForTest();
  sessionStorage.clear();
});

describe('H1 홈 (첫 방문)', () => {
  it('나의 기준 4가지를 안내하고 기준 만들기로 보낸다', async () => {
    renderHome();
    expect(
      await screen.findByRole('heading', { name: '반가워요, 지은님' }),
    ).toBeInTheDocument();
    const steps = screen.getByRole('region', { name: '4가지만 알려 주세요' });
    expect(
      screen.queryByRole('link', { name: '마이페이지' }),
    ).not.toBeInTheDocument();
    expect(
      within(steps)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      '1회사(학교) 위치출퇴근 시간을 계산해요',
      '2찾는 집 종류같은 종류의 실거래와 비교해요',
      '3가까우면 좋은 시설1~3순위, 건너뛰어도 돼요',
      '4중요도가격, 출퇴근, 생활 중 무엇을 볼지',
    ]);
    expect(link('나의 기준 만들기')).toHaveAttribute('href', '/onboarding');
    // 기준이 없으면 저장한 집은 보여 주지 않는다
    expect(screen.queryByText('저장한 집')).not.toBeInTheDocument();
  });

  it('기준을 만든 뒤에는 마이페이지 버튼을 보여 준다', async () => {
    sessionStorage.setItem(MOCK_HAS_CRITERIA_KEY, '1');
    renderHome();
    expect(
      await screen.findByRole('link', { name: '마이페이지' }),
    ).toHaveAttribute('href', '/mypage');
  });
});

describe('H1 홈 (기준 있음)', () => {
  beforeEach(() => {
    sessionStorage.setItem(MOCK_HAS_CRITERIA_KEY, '1');
    sessionStorage.setItem(
      'livehere:mock-criteria',
      JSON.stringify({
        workplace: {
          address: '서울특별시 강남구 강남대로 지하 396',
          buildingName: '강남역',
          bdMgtSn: '1168010100100000001000001',
        },
        buildingType: 'VILLA',
        amenities: ['SUBWAY'],
        preset: 'BALANCED',
        weights: { price: 40, commute: 35, amenity: 25 },
      }),
    );
  });

  it('집 확인하기로 보내고, 저장한 집이 없으면 안내한다', async () => {
    renderHome();
    expect(
      await screen.findByRole('heading', {
        // 시안처럼 두 줄로 나눠 쓴다
        name: /^지은님,\s*오늘 볼 집이 있나요\?$/,
      }),
    ).toBeInTheDocument();
    expect(link(/집 확인하기/)).toHaveAttribute('href', '/check');
    expect(
      await screen.findByText(/^아직 저장한 집이 없어요/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: '전체 보기' }),
    ).not.toBeInTheDocument();
  });

  it('저장한 집은 최근 3개만 보여 주고, 전체 보기로 H2에 보낸다', async () => {
    await seed(4);
    renderHome();
    const saved = await screen.findByRole('region', { name: '저장한 집' });
    const rows = await within(saved).findAllByRole('link', {
      name: /봉천동 빌라 24㎡/,
    });
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('보증금 1,003 / 월세 61');
    expect(rows[0].getAttribute('href')).toMatch(/^\/saved\/.+/);
    expect(link('전체 보기')).toHaveAttribute('href', '/saved');
    // 4번째부터 안 보여도 저장된 걸 알 수 있게 전체 개수를 알려 준다
    expect(within(saved).getByText('4')).toBeInTheDocument();
  });

  it('저장한 집을 불러오지 못하면 다시 시도할 수 있다', async () => {
    fail.list = true;
    renderHome();
    // 목록 요청은 한 번 더 시도한 뒤에 실패로 본다
    expect(
      await screen.findByRole('alert', {}, { timeout: 3000 }),
    ).toHaveTextContent('저장한 집을 불러오지 못했어요.');

    fail.list = false;
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(
      await screen.findByText(/^아직 저장한 집이 없어요/),
    ).toBeInTheDocument();
  });

  it('내 정보를 불러오지 못하면 빈 화면 대신 다시 시도할 수 있다', async () => {
    fail.me = true;
    renderHome();
    expect(
      await screen.findByRole('alert', {}, { timeout: 3000 }),
    ).toHaveTextContent('잠시 후 다시 시도해 주세요.');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      '내 정보를 불러오지 못했어요',
    );

    fail.me = false;
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(await screen.findByText('집 확인하기')).toBeInTheDocument();
  });
});
