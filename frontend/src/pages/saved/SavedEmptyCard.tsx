import emptyHouse from '../../assets/empty-house.png';
import styles from '../Home.module.css';

// 저장한 집이 없을 때 보이는 카드 (홈, 저장한 집 목록 공통). 집 그림이 내려앉은 뒤 둥실 떠 있다
export default function SavedEmptyCard({
  titleAs: Title = 'p',
}: {
  // 저장한 집 목록에서는 화면 제목 역할이라 h1로 쓴다
  titleAs?: 'p' | 'h1';
}) {
  return (
    <div className={styles.savedEmpty}>
      <div className={styles.savedEmptyFigure} aria-hidden="true">
        <span className={styles.savedEmptyShadow} />
        <img
          src={emptyHouse}
          alt=""
          className={styles.savedEmptyArt}
          width={128}
          height={128}
        />
      </div>
      <Title className={styles.savedEmptyTitle}>아직 저장한 집이 없어요</Title>
      <p className={styles.savedEmptyText}>
        집을 확인하고 결과를 저장하면{'\n'}여기서 다시 볼 수 있어요.
      </p>
    </div>
  );
}
