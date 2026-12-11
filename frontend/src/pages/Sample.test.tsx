import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import App from '../App.tsx';
import { createQueryClient } from '../api/queryClient.ts';

it('샘플 지도에서 바로 로그인하러 시작 화면으로 간다', async () => {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={['/sample?view=nearby']}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  expect(await screen.findByText('예시 거래 12건')).toBeInTheDocument();
  fireEvent.click(
    screen.getByRole('button', { name: '로그인하고 내 집 확인하기' }),
  );
  expect(
    await screen.findByText('로그인 전에 샘플 결과 보기'),
  ).toBeInTheDocument();
});

it('샘플 결과도 판정과 항목마다 점수 안내(i)를 연다', async () => {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={['/sample']}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: '판정 안내' }));
  expect(
    screen.getByRole('dialog', { name: '판정은 이렇게 정해요' }),
  ).toHaveTextContent('= 87점');
  fireEvent.click(screen.getByRole('button', { name: '닫기' }));
  fireEvent.click(screen.getByRole('button', { name: '출퇴근 점수 안내' }));
  expect(
    screen.getByRole('dialog', { name: '출퇴근 점수는 이렇게 매겨요' }),
  ).toHaveTextContent('45분');
});
