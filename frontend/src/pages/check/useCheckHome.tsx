import { useState } from 'react';
import DiscardDialog from '../../components/DiscardDialog.tsx';
import { useHome } from '../../hooks/useHome.ts';
import { useCheck } from './checkState.ts';

export function useCheckHome(hasLocalInput = false) {
  const { draft, startDraft } = useCheck();
  const home = useHome();
  const [exiting, setExiting] = useState(false);
  // 저장한 집으로 채운 입력은 사용자가 넣은 것이 아니므로, 시작한 입력과 달라진 것만 본다
  const hasInput =
    hasLocalInput ||
    Object.entries(draft).some(
      ([key, value]) =>
        value != null && value !== startDraft[key as keyof typeof startDraft],
    );
  return {
    askHome: () => setExiting(true),
    dialog: exiting ? (
      <DiscardDialog
        hasInput={hasInput}
        onCancel={() => setExiting(false)}
        onConfirm={home}
      />
    ) : null,
  };
}
