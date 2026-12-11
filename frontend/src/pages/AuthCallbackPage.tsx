import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { getLastLoginProvider, getMe } from '../api/auth.ts';
import { refreshAccessToken } from '../api/session.ts';
import { clearReturnTo, peekReturnTo } from '../utils/returnTo.ts';
import type { StartNotice } from './StartPage.tsx';

// 소셜 로그인을 마치면 백엔드가 보내 주는 곳 (/auth/callback)
// - 성공: refresh 쿠키가 심겨 있으니 refresh로 accessToken을 받고 홈으로.
//   로그인 전에 가려던 화면이 있으면 그리로 보낸다 (약관 동의 전이면 홈에서 약관부터)
// - 실패(?error=login_failed): 시작 화면으로 돌아가 S0F 안내
export default function AuthCallbackPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const failed = params.has('error');

  useEffect(() => {
    const fail = () =>
      navigate('/start', {
        replace: true,
        state: {
          notice: 'loginFailed',
          provider: getLastLoginProvider(),
        } satisfies StartNotice,
      });

    if (failed) {
      fail();
      return;
    }
    void refreshAccessToken().then(async (token) => {
      if (!token) {
        fail();
        return;
      }
      const returnTo = peekReturnTo();
      const me = returnTo
        ? await queryClient
            .fetchQuery({ queryKey: ['me'], queryFn: getMe })
            .catch(() => null)
        : null;
      clearReturnTo();
      navigate(returnTo && me?.termsAgreed ? returnTo : '/', { replace: true });
    });
  }, [failed, navigate, queryClient]);

  return (
    <main className="page" aria-busy="true">
      <p>로그인하는 중…</p>
    </main>
  );
}
