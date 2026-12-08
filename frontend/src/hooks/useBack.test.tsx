import { fireEvent, render, screen } from '@testing-library/react';
import { BrowserRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { useBack } from './useBack.ts';

function Page() {
  const back = useBack('/parent');
  return (
    <button type="button" onClick={back}>
      뒤로 가기
    </button>
  );
}

function renderAt(state: object) {
  // 주소로 바로 들어온 뒤 다른 화면으로 바뀐(replace) 첫 칸: key는 'default'가 아니고 idx는 0
  window.history.replaceState(state, '', '/page');
  render(
    <BrowserRouter>
      <Routes>
        <Route path="/parent" element={<p>상위 화면</p>} />
        <Route path="/page" element={<Page />} />
      </Routes>
    </BrowserRouter>,
  );
}

describe('useBack', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));

  it('바로 들어와 바뀐 첫 칸이면 앱 밖으로 나가지 않고 상위 화면을 연다 (#165)', () => {
    renderAt({ usr: null, key: 'replaced', idx: 0 });
    fireEvent.click(screen.getByRole('button', { name: '뒤로 가기' }));
    expect(screen.getByText('상위 화면')).toBeInTheDocument();
    expect(window.history.state.idx).toBe(0);
  });

  it('첫 칸 위에 가드만 있어도 상위 화면을 연다', () => {
    renderAt({
      usr: { backGuard: true, backGuardBase: 'replaced' },
      key: 'guard',
      idx: 1,
    });
    fireEvent.click(screen.getByRole('button', { name: '뒤로 가기' }));
    expect(screen.getByText('상위 화면')).toBeInTheDocument();
  });
});
