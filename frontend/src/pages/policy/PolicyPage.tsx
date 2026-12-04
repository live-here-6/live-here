import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { SavedNav } from '../saved/SavedRows.tsx';
import styles from './Policy.module.css';

// 개인정보 처리방침, 이용약관, 데이터 출처 문서 화면. 로그인 전에도 볼 수 있다
export default function PolicyPage({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  return (
    <div className={styles.screen}>
      <SavedNav
        title={title}
        backLabel="뒤로 가기"
        onBack={() => navigate(-1)}
      />
      <main className={styles.doc}>{children}</main>
    </div>
  );
}
