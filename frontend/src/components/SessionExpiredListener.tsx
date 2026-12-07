import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { onSessionExpired } from '../api/session.ts';

// 로그인이 끊기면(refresh 실패, 다시 보낸 요청도 401) 받아 둔 서버 데이터를 비우고
// 시작 화면으로 보내 "로그인이 만료됐어요"(S0X)를 보여 준다
export default function SessionExpiredListener() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  useEffect(() => {
    onSessionExpired(() => {
      queryClient.clear();
      navigate('/start', {
        replace: true,
        state: { notice: 'sessionExpired' },
      });
    });
    return () => onSessionExpired(null);
  }, [navigate, queryClient]);

  return null;
}
