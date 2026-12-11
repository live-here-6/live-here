import { useState } from 'react';
import DiscardDialog from '../../components/DiscardDialog.tsx';
import { useHome } from '../../hooks/useHome.ts';
import { INITIAL_CHECK_DRAFT, useCheck } from './checkState.ts';

export function useCheckHome(hasLocalInput = false) {
  const { draft } = useCheck();
  const home = useHome();
  const [exiting, setExiting] = useState(false);
  const hasInput =
    hasLocalInput ||
    Object.entries(draft).some(
      ([key, value]) =>
        value != null &&
        value !== INITIAL_CHECK_DRAFT[key as keyof typeof INITIAL_CHECK_DRAFT],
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
