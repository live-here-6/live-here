import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter, Route, Routes } from 'react-router';
import { useHome } from './useHome.ts';
import BackGuardRoot from '../components/BackGuardRoot.tsx';

function ReviewPage() {
  const home = useHome();
  return <button onClick={home}>검토용 홈 이동</button>;
}

// 검토용 재현: 홈 이동 뒤에도 앞으로 가기 기록이 남는지 확인한다.
test('홈 이동 후 뒤로 가기와 앞으로 가기로 폐기한 경로가 열리지 않는다', async () => {
  window.history.replaceState(
    { usr: null, key: 'before-app', idx: -1 },
    '',
    '/before-app',
  );
  window.history.pushState(
    { usr: null, key: 'review-first', idx: 0 },
    '',
    '/',
  );
  window.history.pushState(
    { usr: null, key: 'review-input', idx: 1 },
    '',
    '/review-input',
  );
  render(
    <BrowserRouter>
      <BackGuardRoot />
      <Routes>
        <Route path="/" element={<p>검토용 홈</p>} />
        <Route path="/before-app" element={<p>앱 진입 전 화면</p>} />
        <Route path="/review-input" element={<ReviewPage />} />
      </Routes>
    </BrowserRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: '검토용 홈 이동' }));
  await waitFor(() => expect(window.location.pathname).toBe('/'));
  await waitFor(() => expect(window.history.state.idx).toBe(0));
  expect(window.location.pathname).toBe('/');
  window.history.back();
  await waitFor(() => expect(window.location.pathname).toBe('/before-app'));
  window.history.forward();
  await waitFor(() => expect(window.history.state.idx).toBe(0));
  window.history.forward();
  await waitFor(() => expect(window.history.state.idx).toBe(1));
  expect(window.location.pathname).toBe('/');
  window.history.back();
  await waitFor(() => expect(window.history.state.idx).toBe(0));
  expect(window.location.pathname).toBe('/');
  expect(
    screen.queryByRole('button', { name: '검토용 홈 이동' }),
  ).not.toBeInTheDocument();
});
