import { ChevronLeftIcon } from '../../components/icons.tsx';
import styles from './Result.module.css';

interface Props {
  title: string;
  // ‹: 값이 채워진 B1로 돌아간다 (PRD 9.2)
  onBack: () => void;
  // 결과 화면(B3 계열, E2)에만 있는 "나가기": 홈(H1)으로
  onExit?: () => void;
}

export default function ResultNav({ title, onBack, onExit }: Props) {
  return (
    <header className={styles.nav}>
      <button
        type="button"
        className={styles.back}
        onClick={onBack}
        aria-label="입력 화면으로 돌아가기"
      >
        <ChevronLeftIcon width={22} height={22} />
      </button>
      <span className={styles.navTitle}>{title}</span>
      {onExit && (
        <button type="button" className={styles.exit} onClick={onExit}>
          나가기
        </button>
      )}
    </header>
  );
}
