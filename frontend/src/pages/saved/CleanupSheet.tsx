import { useMutation } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { deleteSavedEvaluations, SAVED_LIMIT } from '../../api/evaluation.ts';
import resultStyles from '../check/Result.module.css';
import { BottomSheet } from '../check/ResultSheets.tsx';
import styles from './Saved.module.css';
import { toggled, useSavedList } from './savedList.ts';
import { MoreButton, SavedRows } from './SavedRows.tsx';

// S2S 기록 정리 시트: 저장 공간이 다 찼을 때 지울 기록을 골라 지우고, 보던 결과를 바로 저장한다.
// 목록처럼 점수는 보여 주지 않는다 (점수를 저장하지 않음)
export default function CleanupSheet({
  onDeleted,
  onClose,
}: {
  onDeleted: () => void;
  onClose: () => void;
}) {
  const { query, items, total } = useSavedList();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const remove = useMutation({
    mutationFn: () => deleteSavedEvaluations([...selected]),
    onSuccess: onDeleted,
  });

  // 지우는 중에는 닫지 않는다. 닫아도 삭제와 이어지는 저장은 계속되므로
  const { isPending } = remove;
  const close = useCallback(() => {
    if (!isPending) onClose();
  }, [isPending, onClose]);

  return (
    <BottomSheet title="지울 기록을 골라 주세요" onClose={close}>
      <p className={resultStyles.lead}>
        저장한 집 {total} / {SAVED_LIMIT}개<br />
        선택한 기록을 지우고 이 집을 저장해요.
      </p>
      {query.isError && (
        <p className={resultStyles.saveError} role="alert">
          저장한 집을 불러오지 못했어요.
        </p>
      )}
      <div className={styles.sheetList}>
        <SavedRows
          items={items}
          selected={selected}
          onToggle={(id) => setSelected(toggled(selected, id))}
        />
        <MoreButton query={query} />
      </div>
      {remove.isError && (
        <p className={resultStyles.saveError} role="alert">
          지우지 못했어요. 잠시 후 다시 시도해 주세요.
        </p>
      )}
      <button
        type="button"
        className={resultStyles.primary}
        disabled={selected.size === 0 || remove.isPending}
        onClick={() => remove.mutate()}
      >
        {isPending
          ? '지우는 중…'
          : selected.size > 0
            ? `${selected.size}개 지우고 이 결과 저장하기`
            : '지울 기록을 골라 주세요'}
      </button>
    </BottomSheet>
  );
}
