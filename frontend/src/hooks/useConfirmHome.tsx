import { useState } from 'react';
import DiscardDialog from '../components/DiscardDialog.tsx';

export function useConfirmHome(onConfirm: () => void) {
  const [open, setOpen] = useState(false);
  return {
    askHome: () => setOpen(true),
    dialog: open ? (
      <DiscardDialog
        hasInput={false}
        onCancel={() => setOpen(false)}
        onConfirm={onConfirm}
      />
    ) : null,
  };
}
