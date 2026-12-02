import { Link } from 'react-router';

// H1 홈은 별도 작업. 지금은 온보딩으로 들어가는 입구만 둔다
export default function HomePage() {
  return (
    <main className="page">
      <h1>여기살각</h1>
      <p>먼저 나만의 기준을 만들어요.</p>
      <Link to="/onboarding">나의 기준 만들기</Link>
    </main>
  );
}
