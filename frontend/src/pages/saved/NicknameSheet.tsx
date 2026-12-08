import { useState, type MouseEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  updateSavedNickname,
  type SavedSummary,
} from '../../api/evaluation.ts';
import ModalLayer from '../../components/ModalLayer.tsx';
import { showToast } from '../../hooks/useToast.ts';
import { closeLayer } from '../../hooks/useModal.ts';
import { savedMoney, savedTitle } from '../../utils/saved.ts';
import { SAVED_QUERY_KEY } from './savedList.ts';
import resultStyles from '../check/Result.module.css';
import styles from './Saved.module.css';

export default function NicknameSheet({
  item,
  onClose,
}: {
  item: SavedSummary;
  onClose: () => void;
}) {
  const [value, setValue] = useState(item.nickname ?? '');
  const client = useQueryClient();
  const update = useMutation({
    mutationFn: (nickname: string | null) =>
      updateSavedNickname(item.id, nickname),
    onSuccess: async (saved, nickname) => {
      client.setQueryData([...SAVED_QUERY_KEY, item.id], saved);
      await client.invalidateQueries({ queryKey: SAVED_QUERY_KEY });
      showToast(nickname ? '별명을 저장했어요.' : '별명을 지웠어요.');
      onClose();
    },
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
        className={resultStyles.sheet}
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
        {item.nickname && (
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
