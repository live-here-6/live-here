import { useState } from 'react';
import {
  CircleAlertIcon,
  CircleCheckIcon,
  ShareIcon,
} from '../../components/icons.tsx';
import { shareOrCopy } from '../../utils/share.ts';
import styles from './Result.module.css';

const TOAST_MS = 3000;
const TOAST_TEXT = {
  copied: '결과를 복사했어요. 카톡에 붙여 넣어 보내 보세요.',
  failed: '복사하지 못했어요. 잠시 후 다시 시도해 주세요.',
};

// 상단 바 공유 버튼 (결과 화면, 저장한 집 상세). 문구만 보내고 결과는 어디에도 저장하지 않는다
export default function ShareButton({ text }: { text: string }) {
  const [toast, setToast] = useState<keyof typeof TOAST_TEXT | null>(null);
  const onShare = async () => {
    const outcome = await shareOrCopy(text);
    if (outcome !== 'copied' && outcome !== 'failed') return;
    setToast(outcome);
    setTimeout(() => setToast(null), TOAST_MS);
  };
  return (
    <>
      <button
        type="button"
        className={styles.share}
        aria-label="결과 공유하기"
        onClick={() => void onShare()}
      >
        <ShareIcon width={20} height={20} />
      </button>
      {toast && (
        <div className={`${styles.toast} ${styles.navToast}`} role="status">
          {toast === 'copied' ? (
            <CircleCheckIcon width={16} height={16} />
          ) : (
            <CircleAlertIcon width={16} height={16} />
          )}
          <p>{TOAST_TEXT[toast]}</p>
        </div>
      )}
    </>
  );
}
