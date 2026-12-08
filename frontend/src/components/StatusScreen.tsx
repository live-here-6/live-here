import type { ReactNode } from 'react';
import styles from '../pages/check/Result.module.css';

interface Action {
  label: string;
  onClick: () => void;
}

interface Props {
  // 상단 바 가운데 글자 (E3 연결 오류와 같은 자리)
  navTitle: string;
  title: string;
  subtitle: ReactNode;
  primary: Action;
  secondary?: Action;
}

// 화면 전체가 오류이거나 비었을 때 쓰는 화면. E3 연결 오류와 같은 모양
// (큰 제목, 회색 설명, 아래쪽 버튼)으로 404, 앱 오류, 홈 오류를 맞춘다
export default function StatusScreen({
  navTitle,
  title,
  subtitle,
  primary,
  secondary,
}: Props) {
  return (
    <div className={styles.screen}>
      <header className={styles.nav}>
        <span className={styles.navTitle}>{navTitle}</span>
      </header>
      <main className={styles.message}>
        <div className={styles.heading}>
          <h1 className={styles.title}>{title}</h1>
          <p className={styles.subtitle} role="alert">
            {subtitle}
          </p>
        </div>
      </main>
      <footer className={styles.footer}>
        {secondary && (
          <button
            type="button"
            className={styles.secondary}
            onClick={secondary.onClick}
          >
            {secondary.label}
          </button>
        )}
        <button
          type="button"
          className={styles.primary}
          onClick={primary.onClick}
        >
          {primary.label}
        </button>
      </footer>
    </div>
  );
}
