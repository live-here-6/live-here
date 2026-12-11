import { useEffect, useRef } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { refreshAccessToken } from '../api/session.ts';
import { useSessionStatus } from '../hooks/useSession.ts';
import { rememberReturnTo } from '../utils/returnTo.ts';

// 로그인이 필요한 화면을 감싼다 (로그인 필수, 게스트 없음)
// 처음 들어오거나 새로고침하면 refresh부터 불러 로그인을 이어 가고, 실패하면 시작 화면(S0)으로 보낸다.
// 이때 가려던 주소를 적어 두고, 로그인을 마치면 그 화면으로 돌려보낸다
export default function RequireAuth() {
  const status = useSessionStatus();
  const { pathname, search } = useLocation();
  // 로그아웃, 탈퇴처럼 쓰던 중에 로그인이 풀린 건 돌아갈 곳으로 적지 않는다
  const wasAuthenticated = useRef(false);

  useEffect(() => {
    if (status === 'unknown') void refreshAccessToken();
  }, [status]);

  useEffect(() => {
    if (status === 'authenticated') wasAuthenticated.current = true;
    else if (status === 'anonymous' && !wasAuthenticated.current) {
      rememberReturnTo(pathname + search);
    }
  }, [status, pathname, search]);

  if (status === 'unknown') return null;
  if (status === 'anonymous') return <Navigate to="/start" replace />;
  return <Outlet />;
}
