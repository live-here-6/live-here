import { useState } from 'react';
import {
  CircleAlertIcon,
  CircleCheckIcon,
  ShareIcon,
} from '../../components/icons.tsx';
import { toastMotion, useToast } from '../../hooks/useToast.ts';
import { shareOrCopy, shareText, type ShareInput } from '../../utils/share.ts';
import styles from './Result.module.css';
import { BottomSheet } from './ResultSheets.tsx';

const TOAST_TEXT = {
  copied: '결과를 복사했어요. 카톡에 붙여 넣어 보내 보세요.',
  failed: '복사하지 못했어요. 잠시 후 다시 시도해 주세요.',
};

// 상단 바 공유 버튼 (결과 화면, 저장한 집 상세). 보낼 문구를 먼저 보여 주고 보낸다.
// 문구만 보내고 결과는 어디에도 저장하지 않는다
export default function ShareButton({ input }: { input: ShareInput }) {
  const [open, setOpen] = useState(false);
  const [withPrice, setWithPrice] = useState(true);
  const { toast, leaving, show } = useToast<keyof typeof TOAST_TEXT>();
  const text = shareText(input, withPrice);
  const onSend = async () => {
    const outcome = await shareOrCopy(text);
    if (outcome === 'cancelled') return;
    setOpen(false);
    if (outcome === 'shared') return;
    show(outcome);
  };
  return (
    <>
      <button
        type="button"
        className={styles.share}
        aria-label="결과 공유하기"
        onClick={() => setOpen(true)}
      >
        <ShareIcon width={20} height={20} />
      </button>
      {open && (
        <BottomSheet title="공유하기" onClose={() => setOpen(false)}>
          <p className={styles.shareLabel}>이렇게 보내져요</p>
          <p className={styles.sharePreview} aria-label="보낼 문구">
            {text}
          </p>
          {/* 받는 사람 채팅방에 뜨는 링크 미리보기 (index.html og 태그와 같은 내용) */}
          <div className={styles.shareLink} aria-hidden="true">
            <img src="/og-image.png" alt="" />
            <div>
              <b>여기살각</b>
              <span>내 기준으로 이 집의 입지 점수를 매겨요</span>
              <small>livehere.site</small>
            </div>
          </div>
          <label className={styles.shareOption}>
            금액 보이기
            {/* 전역 체크박스 모양(테두리, 체크 그림)이 섞이지 않게 입력은 숨기고 스위치는 따로 그린다 */}
            <input
              type="checkbox"
              role="switch"
              className={styles.switchInput}
              checked={withPrice}
              onChange={(e) => setWithPrice(e.target.checked)}
            />
            <span className={styles.switchTrack} aria-hidden="true" />
          </label>
          <p className={styles.shareHint}>끄면 보증금과 월세는 빼고 보내요</p>
          <button
            type="button"
            className={styles.primary}
            onClick={() => void onSend()}
          >
            {'share' in navigator ? '보내기' : '복사하기'}
          </button>
        </BottomSheet>
      )}
      {toast && (
        <div
          className={`${styles.toast} ${styles.navToast} ${toastMotion(leaving)}`}
          role="status"
        >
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
