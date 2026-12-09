import { useRef, useState, useSyncExternalStore } from 'react';
import { closeLayer } from '../hooks/useModal.ts';
import sheetStyles from '../pages/check/Result.module.css';
import {
  canPromptInstall,
  dismissInstallBanner,
  installPlatform,
  promptInstall,
  shouldShowInstallBanner,
  subscribeInstall,
} from '../utils/installPrompt.ts';
import { LogoMark, ShareIcon, XIcon } from './icons.tsx';
import styles from './InstallBanner.module.css';
import ModalLayer from './ModalLayer.tsx';

// 홈 아래 "홈 화면에 추가" 배너. 안드로이드 크롬은 "추가"로 바로 설치 창을 띄우고,
// 아이폰(과 설치 창이 오지 않은 휴대폰)은 "방법 보기"로 메뉴에서 추가하는 법을 보여 준다
export default function InstallBanner() {
  const canPrompt = useSyncExternalStore(subscribeInstall, canPromptInstall);
  const [closed, setClosed] = useState(false);
  const [guide, setGuide] = useState(false);
  const banner = useRef<HTMLElement>(null);

  if (closed || !shouldShowInstallBanner()) return null;

  const close = () => {
    dismissInstallBanner();
    closeLayer(banner.current, () => setClosed(true));
  };

  const onAdd = async () => {
    if (!canPrompt) {
      setGuide(true);
      return;
    }
    // 설치하면 appinstalled로, 거절하면 X처럼 며칠 쉬었다 다시 띄운다
    if (!(await promptInstall())) close();
  };

  return (
    <>
      <aside
        ref={banner}
        className={styles.banner}
        aria-label="홈 화면에 추가"
        data-layer
      >
        <span className={styles.icon} aria-hidden="true">
          <LogoMark width={22} height={19} />
        </span>
        <p className={styles.text}>
          {'홈 화면에 추가하면\n앱처럼 바로 열 수 있어요'}
        </p>
        <button type="button" className={styles.add} onClick={onAdd}>
          {canPrompt ? '추가' : '방법 보기'}
        </button>
        <button
          type="button"
          className={styles.close}
          onClick={close}
          aria-label="닫기"
        >
          <XIcon width={18} height={18} />
        </button>
      </aside>
      {guide && <InstallGuide onClose={() => setGuide(false)} />}
    </>
  );
}

function InstallGuide({ onClose }: { onClose: () => void }) {
  const ios = installPlatform() === 'ios';
  return (
    <ModalLayer className={sheetStyles.sheetLayer} onClose={onClose}>
      <div
        className={sheetStyles.dim}
        onClick={(event) => closeLayer(event.currentTarget, onClose)}
        aria-hidden="true"
      />
      <div
        className={sheetStyles.sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-guide-title"
      >
        <div className={sheetStyles.sheetHead}>
          <h2 id="install-guide-title" className={sheetStyles.sheetTitle}>
            홈 화면에 추가하는 방법
          </h2>
          <button
            type="button"
            className={sheetStyles.close}
            onClick={(event) => closeLayer(event.currentTarget, onClose)}
            aria-label="닫기"
            data-autofocus
          >
            <XIcon width={22} height={22} />
          </button>
        </div>
        <ol className={styles.steps}>
          <li className={styles.step}>
            <span className={styles.stepNo}>1</span>
            <span className={styles.stepText}>
              {ios ? '화면 아래 공유 버튼을 눌러요' : '오른쪽 위 메뉴를 눌러요'}
            </span>
            <span className={styles.stepIcon} aria-hidden="true">
              {ios ? <ShareIcon width={22} height={22} /> : <MoreIcon />}
            </span>
          </li>
          <li className={styles.step}>
            <span className={styles.stepNo}>2</span>
            <span className={styles.stepText}>
              {ios
                ? "'홈 화면에 추가'를 골라요"
                : "'홈 화면에 추가'나 '앱 설치'를 골라요"}
            </span>
            <span className={styles.stepIcon} aria-hidden="true">
              <PlusSquareIcon />
            </span>
          </li>
          <li className={styles.step}>
            <span className={styles.stepNo}>3</span>
            <span className={styles.stepText}>
              홈 화면의 여기살각 아이콘으로 열어요
            </span>
            <span className={styles.appIcon} aria-hidden="true">
              <LogoMark width={20} height={18} />
            </span>
          </li>
        </ol>
      </div>
    </ModalLayer>
  );
}

// 안드로이드 크롬의 세로 점 세 개 메뉴
function MoreIcon() {
  return (
    <svg width={22} height={22} viewBox="0 0 24 24" fill="currentColor">
      <circle cx="12" cy="5" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="12" cy="19" r="2" />
    </svg>
  );
}

// 사파리 공유 메뉴의 "홈 화면에 추가" 아이콘
function PlusSquareIcon() {
  return (
    <svg
      width={22}
      height={22}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
    >
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <path d="M12 8v8M8 12h8" />
    </svg>
  );
}
