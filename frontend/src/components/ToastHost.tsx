import { useSyncExternalStore } from 'react';
import {
  subscribeToast,
  toastMotion,
  toastSnapshot,
} from '../hooks/useToast.ts';
import { CircleAlertIcon, CircleCheckIcon } from './icons.tsx';
import styles from './Toast.module.css';

// showToast로 띄운 토스트를 그리는 자리. App에 하나만 둔다
export default function ToastHost() {
  const { notice, leaving } = useSyncExternalStore(
    subscribeToast,
    toastSnapshot,
  );
  if (!notice) return null;
  return (
    <div className={styles.host}>
      <div
        key={notice.id}
        className={`${styles.toast} ${toastMotion(leaving)}`}
        role="status"
      >
        {notice.tone === 'done' ? (
          <CircleCheckIcon width={16} height={16} />
        ) : (
          <CircleAlertIcon width={16} height={16} />
        )}
        <p>{notice.text}</p>
      </div>
    </div>
  );
}
