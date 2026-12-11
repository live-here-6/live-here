import { useState, type MouseEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  updateSavedNicknames,
  type SavedEvaluation,
  type SavedSummary,
} from '../../api/evaluation.ts';
import ModalLayer from '../../components/ModalLayer.tsx';
import { showToast } from '../../hooks/useToast.ts';
import { closeLayer } from '../../hooks/useModal.ts';
import { savedMoney, savedTitle } from '../../utils/saved.ts';
import { houseNickname, SAVED_QUERY_KEY } from './savedList.ts';
import resultStyles from '../check/Result.module.css';
import styles from './Saved.module.css';

// 집 별명 창. 아래 시트는 휴대폰 키보드에 거의 다 가려져서(12/10 Henessy) 가운데 창으로 띄우고,
// 키보드가 뜨면 층이 보이는 영역에 맞춰 줄어서(공통 data-layer 규칙) 그 가운데에 뜬다.
// 별명은 집 단위다. 같은 집을 기준만 바꿔 여러 번 저장했으면 그 기록 전부에 같은 별명을 넣는다
export default function NicknameSheet({
  items,
  onClose,
}: {
  items: SavedSummary[];
  onClose: () => void;
}) {
  const [item] = items;
  const current = houseNickname(items);
  const [value, setValue] = useState(current ?? '');
  const client = useQueryClient();
  const update = useMutation({
    // 서버가 묶음 전체를 한 번에 바꾼다. 실패하면 아무것도 바뀌지 않아 목록이 일부만 바뀐 채로 남지 않는다
    mutationFn: (nickname: string | null) =>
      updateSavedNicknames(
        items.map((target) => target.id),
        nickname,
      ),
    onSuccess: async (_, nickname) => {
      for (const target of items) {
        client.setQueryData<SavedEvaluation>(
          [...SAVED_QUERY_KEY, target.id],
          (saved) => saved && { ...saved, nickname },
        );
      }
      await client.invalidateQueries({ queryKey: SAVED_QUERY_KEY });
      showToast(nickname ? '별명을 저장했어요.' : '별명을 지웠어요.');
      onClose();
    },
    // 누가 다른 기기에서 지웠을 수도 있으니 실패해도 목록을 다시 불러온다
    onError: () => client.invalidateQueries({ queryKey: SAVED_QUERY_KEY }),
  });
  const close = () => {
    if (!update.isPending) onClose();
  };
  // 취소, 배경 누르기는 시트가 내려가는 모션 뒤에 닫는다
  const closeWithMotion = (event: MouseEvent<HTMLElement>) => {
    if (!update.isPending) closeLayer(event.currentTarget, onClose);
  };
  const normalized = value.trim();
  return (
    <ModalLayer className={resultStyles.sheetLayer} onClose={close}>
      <div
        className={resultStyles.dim}
        onClick={closeWithMotion}
        aria-hidden="true"
      />
      <form
        className={`${resultStyles.dialog} ${styles.nicknameDialog}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="nickname-title"
        onSubmit={(event) => {
          event.preventDefault();
          if (!update.isPending && normalized.length <= 20)
            update.mutate(normalized || null);
        }}
      >
        <h2 id="nickname-title" className={resultStyles.sheetTitle}>
          집 별명
        </h2>
        <p className={styles.note}>
          {savedTitle(item.house)}
          <br />
          {item.house.address}
          <br />
          {savedMoney(item.house)}
        </p>
        <label className={styles.nicknameField}>
          별명
          <input
            data-autofocus
            value={value}
            maxLength={20}
            disabled={update.isPending}
            placeholder="예: 역 앞 햇살집"
            onChange={(event) => setValue(event.target.value)}
          />
          <span>{value.length}/20</span>
        </label>
        <p className={styles.note}>
          별명을 지우면 동네, 집 종류, 면적으로 표시해요.
        </p>
        {update.isError && (
          <p role="alert" className={resultStyles.saveError}>
            저장하지 못했어요. 다시 시도해 주세요.
          </p>
        )}
        <div className={`${resultStyles.secondaryRow} ${resultStyles.evenRow}`}>
          <button
            type="button"
            className={resultStyles.secondary}
            onClick={closeWithMotion}
            disabled={update.isPending}
          >
            취소
          </button>
          <button
            type="submit"
            className={resultStyles.primary}
            disabled={update.isPending || normalized.length > 20}
          >
            {update.isPending ? '저장하는 중…' : '저장'}
          </button>
        </div>
        {current && (
          <button
            type="button"
            className={styles.nicknameButton}
            disabled={update.isPending}
            onClick={() => update.mutate(null)}
          >
            별명만 지우기
          </button>
        )}
      </form>
    </ModalLayer>
  );
}
