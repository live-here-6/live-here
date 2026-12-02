import { Navigate, useNavigate } from 'react-router';
import { ChevronLeftIcon } from '../../components/icons.tsx';
import {
  CHECK_PATH,
  missingFields,
  toCheckRequest,
  useCheck,
} from './checkState.ts';
import styles from './House.module.css';

// B2 살펴보는 중 자리. 로딩 화면과 결과 연결은 다음 작업에서 만든다.
// 지금은 B1에서 넘어온 값이 맞게 모였는지만 보여 준다
export default function CheckLoadingPage() {
  const navigate = useNavigate();
  const { draft } = useCheck();

  const request =
    draft.buildingType && missingFields(draft).length === 0
      ? toCheckRequest(draft, draft.buildingType)
      : null;
  if (!request) return <Navigate to={CHECK_PATH.INPUT} replace />;

  return (
    <div className={styles.screen}>
      <header className={styles.nav}>
        <button
          type="button"
          className={styles.back}
          onClick={() => navigate(CHECK_PATH.INPUT)}
          aria-label="뒤로 가기"
        >
          <ChevronLeftIcon width={22} height={22} />
        </button>
        <span className={styles.navTitle}>살펴보는 중</span>
      </header>
      <main className={styles.placeholder}>
        <h1 className={styles.title}>{request.placeName} 조건을 살펴볼게요</h1>
        <p>로딩 화면과 결과 화면은 다음 작업에서 연결해요.</p>
      </main>
    </div>
  );
}
