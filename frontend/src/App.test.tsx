import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import App from './App.tsx';
import { MOCK_TERMS_AGREED_KEY } from './api/mock.ts';
import { createQueryClient } from './api/queryClient.ts';
import {
  clearSession,
  resetSessionForTest,
  setAccessToken,
  startMockSession,
} from './api/session.ts';

function renderAt(path: string | { pathname: string; state?: unknown }) {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

// 약관 동의 화면은 policy 테스트에서 본다
beforeEach(() => {
  sessionStorage.setItem(MOCK_TERMS_AGREED_KEY, '1');
});

afterEach(() => {
  resetSessionForTest();
  sessionStorage.clear();
});

describe('App', () => {
  it('로그인했으면 홈 화면을 보여 준다', async () => {
    setAccessToken('test-token');
    renderAt('/');
    expect(
      await screen.findByRole('heading', { name: '여기살각' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('link', { name: '나의 기준 만들기' }),
    ).toBeInTheDocument();
  });

  it('없는 주소는 안내 화면을 보여 준다', () => {
    renderAt('/nope');
    expect(screen.getByRole('heading')).toHaveTextContent(
      '페이지를 찾을 수 없어요',
    );
    expect(screen.getByRole('button', { name: '홈으로' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '홈으로' }));
    expect(
      screen.getByRole('alertdialog', { name: '홈으로 이동할까요?' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '취소' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});

describe('로그인 (S0)', () => {
  it('로그인하지 않았으면 홈 대신 시작 화면(S0)으로 보낸다', async () => {
    renderAt('/');
    expect(
      await screen.findByRole('button', { name: '카카오로 시작하기' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Google로 시작하기' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('로그인이 필요한 온보딩도 로그인 전이면 시작 화면으로 보낸다', async () => {
    renderAt('/onboarding/workplace');
    expect(
      await screen.findByRole('button', { name: '카카오로 시작하기' }),
    ).toBeInTheDocument();
  });

  it('새로고침해도 refresh 쿠키가 살아 있으면 로그인을 이어 간다', async () => {
    startMockSession();
    renderAt('/');
    expect(
      await screen.findByRole('heading', { name: '여기살각' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '카카오로 시작하기' }),
    ).not.toBeInTheDocument();
  });

  it('로그인이 만료돼서 오면 S0X 안내를 보여 준다', () => {
    clearSession();
    renderAt({ pathname: '/start', state: { notice: 'sessionExpired' } });
    expect(screen.getByRole('status')).toHaveTextContent(
      '로그인이 만료됐어요. 다시 로그인하면 이어서 쓸 수 있어요.',
    );
  });
});

describe('샘플 결과 (#154)', () => {
  it('로그인 전에 샘플 결과를 보고 시작 화면으로 돌아온다', async () => {
    renderAt('/start');
    fireEvent.click(
      screen.getByRole('link', { name: '로그인 전에 샘플 결과 보기' }),
    );
    expect(screen.getByText('샘플')).toBeInTheDocument();
    expect(screen.getByLabelText('판정')).toHaveTextContent('살각87점');

    fireEvent.click(
      screen.getByRole('button', { name: '로그인하고 내 집 확인하기' }),
    );
    expect(
      screen.getByRole('button', { name: '카카오로 시작하기' }),
    ).toBeInTheDocument();
  });
});

describe('로그인 콜백 (/auth/callback)', () => {
  it('로그인 실패면 누른 서비스 이름으로 S0F 안내를 보여 준다', async () => {
    sessionStorage.setItem('livehere:last-login-provider', 'GOOGLE');
    renderAt('/auth/callback?error=login_failed');
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Google 로그인을 마치지 못했어요.',
    );
  });

  it('누른 서비스를 모르면 시안대로 카카오로 안내한다', async () => {
    renderAt('/auth/callback?error=login_failed');
    expect(await screen.findByRole('status')).toHaveTextContent(
      '카카오 로그인을 마치지 못했어요.',
    );
  });

  it('로그인 성공이면 accessToken을 받고 홈으로 간다', async () => {
    startMockSession();
    renderAt('/auth/callback');
    expect(
      await screen.findByRole('heading', { name: '여기살각' }),
    ).toBeInTheDocument();
  });

  it('성공으로 왔는데 refresh가 실패하면 S0F 안내', async () => {
    renderAt('/auth/callback');
    expect(await screen.findByRole('status')).toHaveTextContent(
      '로그인을 마치지 못했어요.',
    );
  });
});
