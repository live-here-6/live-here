import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { SavedSummary } from '../../api/evaluation.ts';
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PencilIcon,
} from '../../components/icons.tsx';
import { PRESET_LABEL } from '../../constants/score.ts';
import {
  savedDate,
  savedMoney,
  savedTitle,
  savedWeights,
} from '../../utils/saved.ts';
import resultStyles from '../check/Result.module.css';
import styles from './Saved.module.css';
import {
  clashPlaces,
  groupSaved,
  houseNickname,
  SAVED_PATH,
  savedDetailPath,
} from './savedList.ts';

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

function RowText({ item, place }: { item: SavedSummary; place?: string }) {
  return (
    <span className={styles.rowText}>
      <span className={styles.rowTitle}>
        {item.nickname || savedTitle(item.house)}
      </span>
      {place && <span className={styles.rowDetail}>{place}</span>}
      <span className={styles.rowDetail}>
        {savedMoney(item.house)} / {savedDate(item.createdAt)}
      </span>
    </span>
  );
}

// 묶음 위쪽: 집 이름(별명)과 금액, "같은 집 N개". 별명은 이 자리에서만 바꾼다
function GroupHead({
  items,
  place,
  onEditNickname,
}: {
  items: SavedSummary[];
  place?: string;
  onEditNickname?: (items: SavedSummary[]) => void;
}) {
  const [first] = items;
  const nickname = houseNickname(items);
  return (
    <div className={styles.groupHead}>
      <span className={styles.rowText}>
        <span className={styles.rowTitle}>
          {nickname || savedTitle(first.house)}
          <span className={styles.sameBadge}>같은 집 {items.length}개</span>
        </span>
        {place && <span className={styles.rowDetail}>{place}</span>}
        <span className={styles.rowDetail}>{savedMoney(first.house)}</span>
      </span>
      {onEditNickname && (
        <button
          type="button"
          className={styles.nicknameButton}
          onClick={() => onEditNickname(items)}
          aria-label={nickname ? '별명 수정' : '별명 추가'}
        >
          <PencilIcon width={18} height={18} />
        </button>
      )}
    </div>
  );
}

// 홈: 같은 집 묶음을 펼치지 않고 한 줄로만 보여 주고, 누르면 저장한 집 목록으로 간다
function GroupLine({
  items,
  place,
}: {
  items: SavedSummary[];
  place?: string;
}) {
  const [first] = items;
  const latest = items[items.length - 1];
  return (
    <Link className={styles.row} to={SAVED_PATH}>
      <span className={styles.rowText}>
        <span className={styles.rowTitle}>
          {houseNickname(items) || savedTitle(first.house)}
          <span className={styles.sameBadge}>같은 집 {items.length}개</span>
        </span>
        {place && <span className={styles.rowDetail}>{place}</span>}
        <span className={styles.rowDetail}>
          {savedMoney(first.house)} / {savedDate(latest.createdAt)}
        </span>
      </span>
    </Link>
  );
}

// 같은 집을 기준만 바꿔 여러 번 저장했으면 접히는 묶음 하나로 모은다.
// 제목과 금액은 한 번만 쓰고, 펼치면 기록마다 프리셋 이름과 중요도를 보여 준다
function GroupRows({
  items,
  place,
}: {
  items: SavedSummary[];
  place?: string;
}) {
  // 처음에는 접어 둬서 한 줄처럼 보이고, 누르면 기록들이 펼쳐진다
  const [open, setOpen] = useState(false);
  const [first] = items;
  const nickname = houseNickname(items);
  const latest = items[items.length - 1];
  const listId = `saved-group-${first.id}`;
  return (
    <div className={styles.group} data-open={open || undefined}>
      <button
        type="button"
        className={styles.groupToggle}
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen(!open)}
      >
        <span className={styles.rowText}>
          <span className={styles.rowTitle}>
            {nickname || savedTitle(first.house)}
            <span className={styles.sameBadge}>같은 집 {items.length}개</span>
          </span>
          {place && <span className={styles.rowDetail}>{place}</span>}
          <span className={styles.rowDetail}>
            {savedMoney(first.house)} / {savedDate(latest.createdAt)}
          </span>
        </span>
        <ChevronDownIcon
          width={18}
          height={18}
          className={styles.groupArrow}
          aria-hidden="true"
        />
      </button>
      {open && (
        <ul id={listId} className={styles.groupItems}>
          {items.map((item) => (
            <li key={item.id}>
              <Link className={styles.groupItem} to={savedDetailPath(item.id)}>
                <span className={styles.groupPreset}>
                  {PRESET_LABEL[item.criteria.preset]}
                </span>
                <span className={styles.groupText}>
                  {savedWeights(item.criteria.weights)}
                </span>
                <ChevronRightIcon
                  width={14}
                  height={14}
                  className={styles.groupChevron}
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// 점수와 판정은 저장하지 않아 목록에 없다 (카카오 정책)
export function SavedRows({
  items,
  limit,
  compact,
  selected,
  onToggle,
  onEditNickname,
}: {
  items: SavedSummary[];
  // 묶음 개수 상한 (홈은 최근 몇 개만)
  limit?: number;
  // 홈: 같은 집 묶음을 펼칠 수 없는 한 줄로
  compact?: boolean;
  // 있으면 고르는 목록 (H2S, S2S)
  selected?: Set<string>;
  onToggle?: (id: string) => void;
  // 별명은 집 단위라 같은 집 기록을 한꺼번에 넘긴다
  onEditNickname?: (items: SavedSummary[]) => void;
}) {
  const groups = groupSaved(items).slice(0, limit);
  // 이름이 겹치는 다른 집은 건물 이름이나 주소를 한 줄 더 보여 구별한다
  const places = clashPlaces(groups);

  // 고를 때도 같은 집은 묶어 두고, 기록마다 체크한다. 별명 버튼은 집마다 하나
  if (selected && onToggle) {
    return (
      <ul className={styles.rows}>
        {groups.map((group) => (
          <li key={group.key}>
            {group.items.length > 1 ? (
              <div className={styles.group}>
                <GroupHead
                  items={group.items}
                  place={places.get(group.key)}
                  onEditNickname={onEditNickname}
                />
                <ul className={styles.groupItems}>
                  {group.items.map((item) => (
                    <li key={item.id}>
                      <label
                        className={styles.groupItem}
                        data-selected={selected.has(item.id) || undefined}
                      >
                        <input
                          type="checkbox"
                          className={styles.checkbox}
                          checked={selected.has(item.id)}
                          onChange={() => onToggle(item.id)}
                        />
                        <span className={styles.groupPreset}>
                          {PRESET_LABEL[item.criteria.preset]}
                        </span>
                        <span className={styles.groupText}>
                          {savedWeights(item.criteria.weights)}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className={styles.editRow}>
                <label
                  className={styles.row}
                  data-selected={selected.has(group.items[0].id) || undefined}
                >
                  <input
                    type="checkbox"
                    className={styles.checkbox}
                    checked={selected.has(group.items[0].id)}
                    onChange={() => onToggle(group.items[0].id)}
                  />
                  <RowText
                    item={group.items[0]}
                    place={places.get(group.key)}
                  />
                </label>
                {onEditNickname && (
                  <button
                    type="button"
                    className={styles.nicknameButton}
                    onClick={() => onEditNickname(group.items)}
                    aria-label={
                      group.items[0].nickname ? '별명 수정' : '별명 추가'
                    }
                  >
                    <PencilIcon width={18} height={18} />
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ul className={styles.rows}>
      {groups.map((group) => (
        <li key={group.key}>
          {group.items.length > 1 ? (
            compact ? (
              <GroupLine items={group.items} place={places.get(group.key)} />
            ) : (
              <GroupRows items={group.items} place={places.get(group.key)} />
            )
          ) : (
            <Link
              className={styles.row}
              to={savedDetailPath(group.items[0].id)}
            >
              <RowText item={group.items[0]} place={places.get(group.key)} />
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
