import ModalLayer from './ModalLayer.tsx';
import styles from '../pages/check/Result.module.css';

// 오른쪽 위 나가기 확인창. 홈에서 시작한 흐름은 홈으로, 저장한 집에서 시작한 흐름은 그 상세로 돌아간다
export default function DiscardDialog({
  onCancel,
  onConfirm,
  toSaved = false,
}: {
  onCancel: () => void;
  onConfirm: () => void;
  toSaved?: boolean;
}) {
  return (
    <ModalLayer className={styles.sheetLayer} onClose={onCancel}>
      <div className={styles.dim} aria-hidden="true" onClick={onCancel} />
      <div
        className={styles.dialog}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="discard-title"
      >
        <h2 id="discard-title" className={styles.sheetTitle}>
          {toSaved ? '저장한 집으로 돌아갈까요?' : '홈으로 이동할까요?'}
        </h2>
        {/* 어느 화면에서 열어도 맞도록 한 문구로 둔다 */}
        <p className={styles.lead}>저장하지 않은 내용은 사라져요.</p>
        <div className={`${styles.secondaryRow} ${styles.evenRow}`}>
          <button
            type="button"
            className={styles.secondary}
            onClick={onCancel}
            data-autofocus
          >
            취소
          </button>
          <button type="button" className={styles.primary} onClick={onConfirm}>
            이동
          </button>
        </div>
      </div>
    </ModalLayer>
  );
}
