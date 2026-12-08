import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import App from './App.tsx';
import { createQueryClient } from './api/queryClient.ts';
// 글꼴 Pretendard (PRD 디자인 시스템). 화면에 쓰인 글자 묶음만 내려받는다
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './index.css';

const queryClient = createQueryClient();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);

// 진입 화면은 너무 빨리 스쳐 지나가지 않게 페이지를 연 뒤 최소 0.8초는 보여 준다
const splash = document.getElementById('splash');
if (splash) {
  setTimeout(
    () => {
      splash.classList.add('hide');
      setTimeout(() => splash.remove(), 300);
    },
    Math.max(0, 800 - performance.now()),
  );
}
