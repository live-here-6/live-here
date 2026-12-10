import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { SquarePenIcon, XIcon } from '../../components/icons.tsx';
import {
  deleteSavedEvaluations,
  SAVED_LIMIT,
  type SavedSummary,
} from '../../api/evaluation.ts';
import NicknameSheet from './NicknameSheet.tsx';
import resultStyles from '../check/Result.module.css';
import { CHECK_PATH, FROM_SAVED_STATE } from '../check/checkState.ts';
import styles from './Saved.module.css';
import { SAVED_QUERY_KEY, toggled, useSavedList } from './savedList.ts';
import { SavedNav, SavedRows } from './SavedRows.tsx';
import SavedEmptyCard from './SavedEmptyCard.tsx';
import ModalLayer from '../../components/ModalLayer.tsx';
import { showToast } from '../../hooks/useToast.ts';
import { closeLayer } from '../../hooks/useModal.ts';
import { useBack } from '../../hooks/useBack.ts';

// H2 저장한 집, H2E 기록 없음, H2S 선택 삭제 (지우기 전에 확인, 되돌릴 수 없어서. 12/7)
export default function SavedListPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { query, items, total } = useSavedList();
  // null이면 보기, Set이면 고르는 중 (H2S)
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const [confirming, setConfirming] = useState(false);
  // 별명은 집 단위라 같은 집 기록을 한꺼번에 고친다
  const [editingNickname, setEditingNickname] = useState<SavedSummary[] | null>(
    null,
  );

  const remove = useMutation({
    mutationFn: deleteSavedEvaluations,
    onSuccess: (_, ids) => {
      setConfirming(false);
      setSelected(null);
      showToast(`${ids.length}개 기록을 지웠어요.`);
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: SAVED_QUERY_KEY }),
  });

  const goHome = useBack('/');

  if (query.isPending) {
    return (
      <div className={resultStyles.screen}>
        <SavedNav title="저장한 집" backLabel="뒤로 가기" onBack={goHome} />
        <div className={styles.skeletonList} aria-busy="true">
          <p className="sr-only" role="status">
            불러오는 중이에요
          </p>
          {[0, 1, 2, 3].map((row) => (
            <span key={row} className={`skeleton ${styles.skeletonRow}`} />
          ))}
        </div>
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className={resultStyles.screen}>
        <SavedNav title="저장한 집" backLabel="뒤로 가기" onBack={goHome} />
        <div className={styles.center}>
          <p role="alert">저장한 집을 불러오지 못했어요.</p>
          <button
            type="button"
            className={resultStyles.secondary}
            onClick={() => void query.refetch()}
          >
            다시 시도
          </button>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className={resultStyles.screen}>
        <SavedNav title="저장한 집" backLabel="뒤로 가기" onBack={goHome} />
        <div className={styles.emptyBody}>
          <SavedEmptyCard titleAs="h1" />
          <button
            type="button"
            className={`${resultStyles.primary} ${styles.emptyButton}`}
            onClick={() =>
              navigate(CHECK_PATH.INPUT, { state: FROM_SAVED_STATE })
            }
          >
            집 확인하기
          </button>
        </div>
      </div>
    );
  }

  if (selected) {
    const allSelected = items.every((item) => selected.has(item.id));
    return (
      <div className={resultStyles.screen}>
        <SavedNav
          title={`${selected.size}개 선택`}
          right={
            <button
              type="button"
              className={resultStyles.exitIcon}
              onClick={() => setSelected(null)}
              aria-label="편집 끝내기"
            >
              <XIcon width={22} height={22} />
            </button>
          }
        />
        <main className={styles.body}>
          <div className={styles.listHead}>
            <h1 className={styles.listTitle}>
              별명을 바꾸거나 지울 집을 선택하세요
            </h1>
            <label className={styles.allCheck}>
              <input
                type="checkbox"
                className={styles.checkbox}
                checked={allSelected}
                onChange={() =>
                  setSelected(
                    new Set(allSelected ? [] : items.map((item) => item.id)),
                  )
                }
                aria-label="전체 선택"
              />
              전체
            </label>
          </div>
          <SavedRows
            items={items}
            selected={selected}
            onToggle={(id) => setSelected(toggled(selected, id))}
            onEditNickname={setEditingNickname}
          />
        </main>
        <footer className={resultStyles.footer}>
          <button
            type="button"
            className={`${styles.dark} ${styles.deleteButton}`}
            disabled={selected.size === 0}
            onClick={() => {
              remove.reset();
              setConfirming(true);
            }}
          >
            {`선택한 집 ${selected.size}개 삭제`}
          </button>
        </footer>
        {editingNickname && (
          <NicknameSheet
            items={editingNickname}
            onClose={() => setEditingNickname(null)}
          />
        )}
        {confirming && (
          <ModalLayer
            className={resultStyles.sheetLayer}
            onClose={() => {
              if (!remove.isPending) setConfirming(false);
            }}
          >
            <div className={resultStyles.dim} aria-hidden="true" />
            <div
              className={resultStyles.dialog}
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="delete-selected-title"
            >
              <h2
                id="delete-selected-title"
                className={resultStyles.sheetTitle}
              >
                {selected.size}개 기록을 지울까요?
              </h2>
              <p className={resultStyles.lead}>지운 뒤에는 되돌릴 수 없어요.</p>
              {remove.isError && (
                <p className={resultStyles.saveError} role="alert">
                  지우지 못했어요. 잠시 후 다시 시도해 주세요.
                </p>
              )}
              <div
                className={`${resultStyles.secondaryRow} ${resultStyles.evenRow}`}
              >
                <button
                  type="button"
                  className={resultStyles.secondary}
                  disabled={remove.isPending}
                  onClick={(event) =>
                    closeLayer(event.currentTarget, () => setConfirming(false))
                  }
                  data-autofocus
                >
                  취소
                </button>
                <button
                  type="button"
                  className={styles.dark}
                  disabled={remove.isPending}
                  onClick={() => remove.mutate([...selected])}
                >
                  {remove.isPending ? '지우는 중…' : '지우기'}
                </button>
              </div>
            </div>
          </ModalLayer>
        )}
      </div>
    );
  }

  return (
    <div className={resultStyles.screen}>
      <SavedNav
        title="저장한 집"
        backLabel="뒤로 가기"
        onBack={goHome}
        right={
          <button
            type="button"
            className={resultStyles.exitIcon}
            onClick={() => {
              remove.reset();
              setSelected(new Set());
            }}
            aria-label="편집"
          >
            <SquarePenIcon width={21} height={21} />
          </button>
        }
      />
      <main className={styles.body}>
        <div className={styles.listHead}>
          <h1 className={styles.listTitle}>저장한 집</h1>
          <span className={styles.count}>
            {total} / {SAVED_LIMIT}
          </span>
        </div>
        <SavedRows items={items} />
        <p className={styles.note}>
          {SAVED_LIMIT}개까지 저장할 수 있고, 자동으로 지우지 않아요.{'\n'}다
          차면 오래된 기록을 지운 뒤에 저장해 주세요.
        </p>
      </main>
    </div>
  );
}
