import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { getLastLoginProvider } from '../api/auth.ts';
import { refreshAccessToken } from '../api/session.ts';
import type { StartNotice } from './StartPage.tsx';

// 소셜 로그인을 마치면 백엔드가 보내 주는 곳 (/auth/callback)
// - 성공: refresh 쿠키가 심겨 있으니 refresh로 accessToken을 받고 홈으로
// - 실패(?error=login_failed): 시작 화면으로 돌아가 S0F 안내
export default function AuthCallbackPage() {
  const navigate = useNavigate();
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
    void refreshAccessToken().then((token) => {
      if (token) navigate('/', { replace: true });
      else fail();
    });
  }, [failed, navigate]);

  return (
    <main className="page" aria-busy="true">
      <p>로그인하는 중…</p>
    </main>
  );
}
