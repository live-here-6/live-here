import ModalLayer from './ModalLayer.tsx';
import styles from '../pages/check/Result.module.css';

export default function DiscardDialog({
  onCancel,
  onConfirm,
  hasInput = true,
}: {
  onCancel: () => void;
  onConfirm: () => void;
  hasInput?: boolean;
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
          홈으로 갈까요?
        </h2>
        <p className={styles.lead}>
          {hasInput
            ? '입력한 내용은 사라져요.'
            : '현재 화면을 닫아요.'}
        </p>
        <div className={styles.secondaryRow}>
          <button
            type="button"
            className={styles.secondary}
            onClick={onCancel}
            data-autofocus
          >
            취소
          </button>
          <button type="button" className={styles.primary} onClick={onConfirm}>
            {hasInput ? '나가기' : '홈으로 가기'}
          </button>
        </div>
      </div>
    </ModalLayer>
  );
}
