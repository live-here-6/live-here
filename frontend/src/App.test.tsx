import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import App from './App.tsx';
import { createQueryClient } from './api/queryClient.ts';

function renderAt(path: string) {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('App', () => {
  it('홈 화면을 보여 준다', () => {
    renderAt('/');
    expect(
      screen.getByRole('heading', { name: '여기살각' }),
    ).toBeInTheDocument();
  });

  it('없는 주소는 안내 화면을 보여 준다', () => {
    renderAt('/nope');
    expect(screen.getByText('페이지를 찾을 수 없어요')).toBeInTheDocument();
  });
});
