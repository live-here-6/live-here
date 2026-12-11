import { HomeIcon } from '../../components/icons.tsx';
import { useConfirmHome } from '../../hooks/useConfirmHome.tsx';
import { useHome } from '../../hooks/useHome.ts';
import styles from './Result.module.css';

export default function CheckHomeButton() {
  const { askHome, dialog } = useConfirmHome(useHome());
  return (
    <>
      <button
        type="button"
        className={styles.exitIcon}
        aria-label="홈으로"
        onClick={askHome}
      >
        <HomeIcon width={22} height={22} />
      </button>
      {dialog}
    </>
  );
}
