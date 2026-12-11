import { useState } from 'react';
import DiscardDialog from '../components/DiscardDialog.tsx';

// toSaved: 저장한 집에서 시작한 흐름이라 확인하면 그 상세로 돌아간다
export function useConfirmHome(onConfirm: () => void, toSaved = false) {
  const [open, setOpen] = useState(false);
  return {
    askHome: () => setOpen(true),
    dialog: open ? (
      <DiscardDialog
        toSaved={toSaved}
        onCancel={() => setOpen(false)}
        onConfirm={onConfirm}
      />
    ) : null,
  };
}
