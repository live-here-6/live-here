import { useEffect } from 'react';
import { Navigate, Outlet } from 'react-router';
import { refreshAccessToken } from '../api/session.ts';
import { useSessionStatus } from '../hooks/useSession.ts';

// 로그인이 필요한 화면을 감싼다 (로그인 필수, 게스트 없음)
// 처음 들어오거나 새로고침하면 refresh부터 불러 로그인을 이어 가고, 실패하면 시작 화면(S0)으로 보낸다
export default function RequireAuth() {
  const status = useSessionStatus();

  useEffect(() => {
    if (status === 'unknown') void refreshAccessToken();
  }, [status]);

  if (status === 'unknown') return null;
  if (status === 'anonymous') return <Navigate to="/start" replace />;
  return <Outlet />;
}
