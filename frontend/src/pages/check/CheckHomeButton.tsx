import { HomeIcon } from '../../components/icons.tsx';
import { useCheckHome } from './useCheckHome.tsx';
import styles from './Result.module.css';

export default function CheckHomeButton({
  hasLocalInput = false,
}: {
  hasLocalInput?: boolean;
}) {
  const { askHome, dialog } = useCheckHome(hasLocalInput);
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
