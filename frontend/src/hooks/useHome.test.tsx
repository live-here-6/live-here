import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter, Route, Routes } from 'react-router';
import { useHome } from './useHome.ts';
import BackGuardRoot from '../components/BackGuardRoot.tsx';

function Page() {
  const home = useHome();
  return <button onClick={home}>홈으로</button>;
}

test.each([0, 3])(
  '기록 %i칸에서 홈은 첫 기록을 바꾸고 이전 화면을 뒤에 두지 않는다',
  async (depth) => {
    window.history.replaceState(
      { usr: null, key: 'first', idx: 0 },
      '',
      depth ? '/' : '/page',
    );
    for (let i = 1; i <= depth; i++) {
      window.history.pushState(
        { usr: null, key: `step${i}`, idx: i },
        '',
        '/page',
      );
    }
    render(
      <BrowserRouter>
        <BackGuardRoot />
        <Routes>
          <Route path="/" element={<p>홈 화면</p>} />
          <Route path="/page" element={<Page />} />
        </Routes>
      </BrowserRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: '홈으로' }));
    await waitFor(() => expect(window.location.pathname).toBe('/'));
    await waitFor(() => expect(window.history.state.idx).toBe(0));
    expect(screen.getByText('홈 화면')).toBeInTheDocument();
  },
);
