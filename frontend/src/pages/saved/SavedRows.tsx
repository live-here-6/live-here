import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { SavedSummary } from '../../api/evaluation.ts';
import { ChevronLeftIcon } from '../../components/icons.tsx';
import { savedDate, savedMoney, savedTitle } from '../../utils/saved.ts';
import resultStyles from '../check/Result.module.css';
import styles from './Saved.module.css';
import { savedDetailPath, type useSavedList } from './savedList.ts';

export function SavedNav({
  title,
  backLabel,
  onBack,
  right,
}: {
  title: string;
  backLabel?: string;
  onBack?: () => void;
  right?: ReactNode;
}) {
  return (
    <header className={resultStyles.nav}>
      {onBack && (
        <button
          type="button"
          className={resultStyles.back}
          onClick={onBack}
          aria-label={backLabel}
        >
          <ChevronLeftIcon width={22} height={22} />
        </button>
      )}
      <span className={resultStyles.navTitle}>{title}</span>
      {right}
    </header>
  );
}

function RowText({ item }: { item: SavedSummary }) {
  return (
    <span className={styles.rowText}>
      <span className={styles.rowTitle}>
        {item.nickname || savedTitle(item.house)}
      </span>
      <span className={styles.rowDetail}>
        {savedMoney(item.house)} / {savedDate(item.createdAt)}
      </span>
    </span>
  );
}

// 점수와 판정은 저장하지 않아 목록에 없다 (카카오 정책)
export function SavedRows({
  items,
  selected,
  onToggle,
  onEditNickname,
}: {
  items: SavedSummary[];
  // 있으면 고르는 목록 (H2S, S2S)
  selected?: Set<string>;
  onToggle?: (id: string) => void;
  onEditNickname?: (item: SavedSummary) => void;
}) {
  return (
    <ul className={styles.rows}>
      {items.map((item) => (
        <li key={item.id}>
          {selected && onToggle ? (
            <div className={styles.editRow}>
              <label
                className={styles.row}
                data-selected={selected.has(item.id) || undefined}
              >
                <input
                  type="checkbox"
                  className={styles.checkbox}
                  checked={selected.has(item.id)}
                  onChange={() => onToggle(item.id)}
                />
                <RowText item={item} />
              </label>
              {onEditNickname && (
                <button
                  type="button"
                  className={styles.nicknameButton}
                  onClick={() => onEditNickname(item)}
                >
                  {item.nickname ? '별명 수정' : '별명 추가'}
                </button>
              )}
            </div>
          ) : (
            <Link className={styles.row} to={savedDetailPath(item.id)}>
              <RowText item={item} />
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}

export function MoreButton({
  query,
}: {
  query: ReturnType<typeof useSavedList>['query'];
}) {
  if (!query.hasNextPage) return null;
  return (
    <button
      type="button"
      className={styles.more}
      disabled={query.isFetchingNextPage}
      onClick={() => void query.fetchNextPage()}
    >
      {query.isFetchingNextPage ? '불러오는 중…' : '10개 더 보기'}
    </button>
  );
}
