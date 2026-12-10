import { QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router';
import App from '../../App.tsx';
import { locateWorkplace } from '../../api/address.ts';
import * as auth from '../../api/auth.ts';
import { ApiError } from '../../api/client.ts';
import * as criteriaApi from '../../api/criteria.ts';
import { getCriteria, saveCriteria } from '../../api/criteria.ts';
import { createQueryClient } from '../../api/queryClient.ts';
import { MOCK_TERMS_AGREED_KEY } from '../../api/mock.ts';
import {
  getSessionStatus,
  resetSessionForTest,
  setAccessToken,
} from '../../api/session.ts';

// 탈퇴 응답을 늦추는 테스트만 gate를 건다. 나머지는 mock API를 그대로 쓴다
const gate: { wait: Promise<void> | null } = { wait: null };
vi.mock('../../api/auth.ts', async (importActual) => {
  const actual = await importActual<typeof auth>();
  return {
    ...actual,
    withdraw: async () => {
      await gate.wait;
      return actual.withdraw();
    },
  };
});

// 회사 위치 확인은 기본 mock, 확인 중 상태를 보는 테스트에서만 바꾼다
vi.mock('../../api/address.ts', async (importActual) => {
  const actual = await importActual<typeof import('../../api/address.ts')>();
  return { ...actual, locateWorkplace: vi.fn(actual.locateWorkplace) };
});

// mock API를 그대로 쓴다 (기준은 sessionStorage에 저장)
function renderAt(path: string) {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      {/* 기준 수정은 마이페이지에서 들어온다. 저장하면 한 칸 뒤(마이페이지)로 간다 */}
      <MemoryRouter
        initialEntries={
          path.startsWith('/mypage/criteria') ? ['/mypage', path] : [path]
        }
        initialIndex={path.startsWith('/mypage/criteria') ? 1 : 0}
      >
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }));

const CRITERIA = {
  workplace: {
    address: '서울특별시 강남구 강남대로 지하 396',
    buildingName: '강남역',
    bdMgtSn: '1168010100100000001000001',
  },
  buildingType: 'VILLA',
  amenities: ['SUBWAY', 'MART'],
  preset: 'BALANCED',
  weights: { price: 40, commute: 35, amenity: 25 },
} satisfies Parameters<typeof saveCriteria>[0];

beforeEach(async () => {
  sessionStorage.clear();
  setAccessToken('test-token');
  await saveCriteria(CRITERIA);
});

afterEach(() => {
  vi.restoreAllMocks();
  gate.wait = null;
  resetSessionForTest();
});

describe('마이페이지', () => {
  it.each(
    [
      { link: '시설 고르러 가기 ›', field: null },
      { link: '시설 다시 고르기 ›', field: 'amenities' },
      { link: '회사 위치 다시 고르기 ›', field: 'workplace.bdMgtSn' },
    ].flatMap((route) =>
      ['뒤로 가기', '브라우저 뒤로'].map((back) => ({ ...route, back })),
    ),
  )(
    '$link 경유 저장 후 $back 이후에는 완료한 중요도 화면을 열지 않는다',
    async ({ link, field, back }) => {
      await saveCriteria({
        ...CRITERIA,
        amenities: [],
        weights: { price: 55, commute: 45, amenity: 0 },
      });
      sessionStorage.setItem(MOCK_TERMS_AGREED_KEY, '1');
      if (field) {
        vi.spyOn(criteriaApi, 'saveCriteria').mockRejectedValueOnce(
          new ApiError(400, 'INVALID_INPUT', '입력을 확인해 주세요', [
            { field, reason: '다시 선택해 주세요' },
          ]),
        );
      }
      function HistoryProbe() {
        const location = useLocation();
        const navigate = useNavigate();
        return (
          <>
            <output data-testid="path">{location.pathname}</output>
            <button onClick={() => navigate(-1)}>브라우저 뒤로</button>
          </>
        );
      }
      render(
        <QueryClientProvider client={createQueryClient()}>
          <MemoryRouter initialEntries={['/', '/mypage']}>
            <App />
            <HistoryProbe />
          </MemoryRouter>
        </QueryClientProvider>,
      );
      fireEvent.click(
        await screen.findByRole('link', { name: '나의 기준 수정' }),
      );
      fireEvent.click(await screen.findByRole('button', { name: '다음' }));
      click('다음');
      click('건너뛰기 (생활 시설 없이 평가)');
      if (field) {
        click('저장');
      }
      fireEvent.click(await screen.findByRole('link', { name: link }));
      click('저장하고 나가기');
      await screen.findByText('균형형');
      click(back);
      await waitFor(() =>
        expect(screen.getByTestId('path')).toHaveTextContent(/^\/$/),
      );
    },
  );

  it('중간 저장을 연속 눌러도 한 번 요청하고 화면을 떠난 뒤 늦은 성공으로 이동하지 않는다', async () => {
    const originalSave = saveCriteria;
    let finish = () => {};
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const save = vi
      .spyOn(criteriaApi, 'saveCriteria')
      .mockImplementationOnce(async (request) => {
        await pending;
        return originalSave(request);
      });
    renderAt('/mypage/criteria/building-type');
    const saveButton = await screen.findByRole('button', {
      name: '저장하고 나가기',
    });
    fireEvent.click(saveButton);
    fireEvent.click(saveButton);
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    click('다음');
    await act(async () => {
      finish();
      await new Promise((resolve) => setTimeout(resolve, 1000));
    });
    expect(
      screen.getByRole('heading', { name: '집 근처에 꼭 필요한 곳은?' }),
    ).toBeInTheDocument();
  });

  it('중간 저장 실패는 편집 상태를 유지하고 재시도로 저장한다', async () => {
    vi.spyOn(criteriaApi, 'saveCriteria').mockRejectedValueOnce(
      new Error('offline'),
    );
    renderAt('/mypage/criteria/building-type');
    fireEvent.click(await screen.findByRole('radio', { name: '오피스텔' }));
    click('저장하고 나가기');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '저장하지 못했어요',
    );
    expect(screen.getByRole('radio', { name: '오피스텔' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    click('저장하고 나가기');
    await screen.findByText('균형형');
    expect(await getCriteria()).toMatchObject({ buildingType: 'OFFICETEL' });
  });

  it.each(['중간', '최종'])(
    '%s 저장 후 앱·브라우저 뒤로가기가 완료한 편집을 다시 열지 않는다',
    async (step) => {
      sessionStorage.setItem(MOCK_TERMS_AGREED_KEY, '1');
      function History() {
        const location = useLocation();
        const navigate = useNavigate();
        return (
          <>
            <output data-testid="path">{location.pathname}</output>
            <button onClick={() => navigate(-1)}>브라우저 뒤로</button>
          </>
        );
      }
      render(
        <QueryClientProvider client={createQueryClient()}>
          <MemoryRouter initialEntries={['/', '/mypage']}>
            <App />
            <History />
          </MemoryRouter>
        </QueryClientProvider>,
      );
      fireEvent.click(
        await screen.findByRole('link', { name: '나의 기준 수정' }),
      );
      fireEvent.click(await screen.findByRole('button', { name: '다음' }));
      click('다음');
      if (step === '최종') click('선택 완료');
      click(step === '최종' ? '저장' : '저장하고 나가기');
      // 시설, 중요도 화면에도 '균형형'이 있으니 마이페이지로 돌아온 것을 링크로 확인한다
      await screen.findByRole('link', { name: '나의 기준 수정' });
      click(step === '최종' ? '브라우저 뒤로' : '뒤로 가기');
      await waitFor(() =>
        expect(screen.getByTestId('path')).toHaveTextContent(/^\/$/),
      );
    },
  );

  it('나의 기준을 보여 준다 (M1)', async () => {
    renderAt('/mypage');
    expect(await screen.findByText('강남역')).toBeInTheDocument();
    expect(screen.getByText('균형형')).toBeInTheDocument();
    expect(
      screen.getByText('가격 40%, 출퇴근 35%, 생활 25%'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: '나의 기준 수정' }),
    ).toBeInTheDocument();
  });

  it('닉네임을 앞뒤 공백 없이 2~12자로 바꾼다', async () => {
    renderAt('/mypage');
    fireEvent.click(await screen.findByRole('button', { name: '닉네임 수정' }));
    const input = screen.getByRole('textbox', { name: '새 닉네임' });
    const save = screen.getByRole('button', { name: '저장' });

    fireEvent.change(input, { target: { value: ' 가 ' } });
    expect(save).toBeDisabled();
    fireEvent.change(input, {
      target: { value: '열세글자가넘는닉네임이에요' },
    });
    expect(save).toBeDisabled();

    fireEvent.change(input, { target: { value: '  집구하는중 ' } });
    fireEvent.click(save);
    expect(await screen.findByText('집구하는중님')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('기준이 없으면 만들기로 안내한다 (M1N)', async () => {
    sessionStorage.clear();
    renderAt('/mypage');
    expect(
      await screen.findByText('아직 나의 기준이 없어요'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: '나의 기준 만들기' }),
    ).toHaveAttribute('href', '/onboarding');
  });

  it('수정 화면은 저장한 기준으로 시작하고, 중간에 저장하고 나가면 마이페이지로 돌아온다', async () => {
    renderAt('/mypage/criteria');
    expect(await screen.findByText('나의 기준 수정')).toBeInTheDocument();
    expect(screen.getByText('선택한 위치').nextSibling).toHaveTextContent(
      '강남역',
    );
    click('다음');
    fireEvent.click(screen.getByRole('radio', { name: '오피스텔' }));
    click('저장하고 나가기');

    expect(await screen.findByText('균형형')).toBeInTheDocument();
    expect(await getCriteria()).toMatchObject({
      ...CRITERIA,
      buildingType: 'OFFICETEL',
    });
  });

  it('새 회사 위치를 확인하는 동안에는 이전 회사로 넘어가거나 저장하지 못한다', async () => {
    vi.mocked(locateWorkplace).mockReturnValueOnce(new Promise(() => {}));
    renderAt('/mypage/criteria');
    expect(await screen.findByText('나의 기준 수정')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('회사 위치 검색'), {
      target: { value: '테헤란로' },
    });
    fireEvent.click(
      await screen.findByRole('button', { name: /강남파이낸스센터/ }),
    );
    expect(screen.getByRole('button', { name: '다음' })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: '저장하고 나가기' }),
    ).toBeDisabled();
  });

  it('마지막 단계에서 저장하면 마이페이지로 돌아온다 (M1E4)', async () => {
    renderAt('/mypage/criteria/weights');
    expect(
      await screen.findByText(
        '바꾼 기준은 새로 확인하는 집에 적용돼요. 저장한 집은 저장 당시 기준으로 다시 확인해요.',
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: '출퇴근' }));
    click('저장');

    expect(await screen.findByText('출퇴근형')).toBeInTheDocument();
  });

  it('시설이 있고 생활 비중이 0%인 기준은 시설 화면에서 그대로 저장해도 중요도가 바뀌지 않는다', async () => {
    const weights = { price: 100, commute: 0, amenity: 0 };
    await saveCriteria({ ...CRITERIA, preset: 'CUSTOM', weights });
    renderAt('/mypage/criteria/building-type');
    fireEvent.click(await screen.findByRole('button', { name: '다음' }));
    await screen.findByRole('button', { name: /지하철역/ });
    click('저장하고 나가기');

    expect(
      await screen.findByRole('link', { name: '나의 기준 수정' }),
    ).toBeInTheDocument();
    expect(await getCriteria()).toMatchObject({
      amenities: CRITERIA.amenities,
      preset: 'CUSTOM',
      weights,
    });
  });

  it('생활 시설을 모두 해제하고 이전 단계에서 저장하면 생활 비중도 0으로 저장한다', async () => {
    renderAt('/mypage/criteria/building-type');
    fireEvent.click(await screen.findByRole('button', { name: '다음' }));
    fireEvent.click(await screen.findByRole('button', { name: /지하철역/ }));
    fireEvent.click(screen.getByRole('button', { name: /마트/ }));
    click('뒤로 가기');
    expect(
      await screen.findByText('어떤 집을 찾고 있나요?'),
    ).toBeInTheDocument();
    click('저장하고 나가기');

    expect(
      await screen.findByRole('link', { name: '나의 기준 수정' }),
    ).toBeInTheDocument();
    const saved = await getCriteria();
    expect(saved?.amenities).toEqual([]);
    expect(saved?.weights.amenity).toBe(0);
    expect(
      saved!.weights.price + saved!.weights.commute + saved!.weights.amenity,
    ).toBe(100);
  });

  it('로그아웃을 한 번 묻고, 하면 시작 화면으로 간다 (D1)', async () => {
    renderAt('/mypage');
    click('로그아웃');
    expect(screen.getByRole('alertdialog')).toHaveTextContent(
      '로그아웃할까요?',
    );
    click('취소');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

    click('로그아웃');
    fireEvent.click(
      screen.getAllByRole('button', { name: '로그아웃' }).at(-1)!,
    );
    expect(await screen.findByText('카카오로 시작하기')).toBeInTheDocument();
  });

  it('탈퇴하면 로그인을 지우고 시작 화면에서 탈퇴했다고 알린다 (D2, S0W)', async () => {
    renderAt('/mypage');
    click('회원 탈퇴');
    expect(screen.getByRole('alertdialog')).toHaveTextContent(
      '지운 뒤에는 되돌릴 수 없어요.',
    );
    click('탈퇴하기');

    expect(await screen.findByText(/탈퇴했어요/)).toBeInTheDocument();
    await waitFor(() => expect(getSessionStatus()).toBe('anonymous'));
    expect(await getCriteria()).toBeNull();
  });

  it('탈퇴하는 중에는 바깥을 눌러도 확인창이 닫히지 않는다', async () => {
    let release = () => {};
    gate.wait = new Promise((resolve) => {
      release = resolve;
    });
    renderAt('/mypage');
    click('회원 탈퇴');
    click('탈퇴하기');
    const dialog = screen.getByRole('alertdialog');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '취소' })).toBeDisabled(),
    );
    fireEvent.click(dialog.previousElementSibling!);
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();

    release();
    expect(await screen.findByText(/탈퇴했어요/)).toBeInTheDocument();
  });
});
