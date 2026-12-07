import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import ModalLayer from './ModalLayer.tsx';

function Page() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <main>
        <button type="button" onClick={() => setOpen(true)}>
          열기
        </button>
        <input aria-label="뒤 입력" />
      </main>
      {open && (
        <ModalLayer className="layer" onClose={() => setOpen(false)}>
          <div data-testid="dim" onClick={() => setOpen(false)} />
          <div role="alertdialog" aria-label="확인">
            <button type="button" onClick={() => setOpen(false)} data-autofocus>
              취소
            </button>
          </div>
        </ModalLayer>
      )}
    </div>
  );
}

describe('ModalLayer', () => {
  it('열면 뒤 화면을 막고 취소로 포커스를 옮기며, 닫으면 풀고 연 버튼으로 돌아간다', () => {
    render(<Page />);
    const opener = screen.getByRole('button', { name: '열기' });
    opener.focus();
    fireEvent.click(opener);

    expect(screen.getByRole('button', { name: '취소' })).toHaveFocus();
    expect(screen.getByLabelText('뒤 입력').closest('[inert]')).not.toBeNull();
    // 층 안(어두운 배경)은 막지 않아 눌러서 닫을 수 있다
    expect(screen.getByTestId('dim').closest('[inert]')).toBeNull();

    fireEvent.click(screen.getByTestId('dim'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.querySelector('[inert]')).toBeNull();
    expect(opener).toHaveFocus();
  });
});
