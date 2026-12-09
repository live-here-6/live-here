import { ChevronLeftIcon, HomeIcon, XIcon } from '../../components/icons.tsx';
import styles from './Result.module.css';
import ShareButton from './ShareButton.tsx';
import type { ShareInput } from '../../utils/share.ts';

interface Props {
  title: string;
  // ‹: 값이 채워진 B1로 돌아간다 (PRD 9.2)
  onBack: () => void;
  // 결과 화면(B3 계열, E2)에만 있는 나가기: 보통 홈(H1)으로
  onExit?: () => void;
  // 나가기가 홈으로 가면 집 아이콘, 저장한 집으로 돌아가면 X 아이콘
  exitHome?: boolean;
  // ‹가 입력 화면이 아닌 곳으로 갈 때 (C1에서 결과로)
  backLabel?: string;
  // 있으면 나가기 왼쪽에 공유 버튼을 둔다
  share?: ShareInput;
}

export default function ResultNav({
  title,
  onBack,
  onExit,
  exitHome = true,
  backLabel = '입력 화면으로 돌아가기',
  share,
}: Props) {
  return (
    <header className={styles.nav}>
      <button
        type="button"
        className={styles.back}
        onClick={onBack}
        aria-label={backLabel}
      >
        <ChevronLeftIcon width={22} height={22} />
      </button>
      <span className={styles.navTitle}>{title}</span>
      {share && <ShareButton input={share} />}
      {onExit && (
        <button
          type="button"
          className={styles.exitIcon}
          onClick={onExit}
          aria-label={exitHome ? '홈으로' : '나가기'}
        >
          {exitHome ? (
            <HomeIcon width={22} height={22} />
          ) : (
            <XIcon width={22} height={22} />
          )}
        </button>
      )}
    </header>
  );
}
