import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { getMe } from '../api/auth.ts';

// H1 홈은 별도 작업. 지금은 GET /api/me의 hasCriteria로 첫 방문과 기준 있음만 나눈다
export default function HomePage() {
  const { data: me } = useQuery({ queryKey: ['me'], queryFn: getMe });

  if (!me) return null;

  return (
    <main className="page">
      <h1>여기살각</h1>
      <Link to="/mypage">마이페이지</Link>
      {me.hasCriteria ? (
        <>
          <p>{me.nickname}님, 오늘 볼 집이 있나요?</p>
          <Link to="/check">집 확인하기</Link>{' '}
          <Link to="/saved">저장한 집</Link>
        </>
      ) : (
        <>
          <p>반가워요, {me.nickname}님. 먼저 나만의 기준을 만들어요.</p>
          <Link to="/onboarding">나의 기준 만들기</Link>
        </>
      )}
    </main>
  );
}
