import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import App from './App.tsx';
import InAppBrowserGate from './components/InAppBrowserGate.tsx';
import { createQueryClient } from './api/queryClient.ts';
// 안드로이드 설치 창(beforeinstallprompt)을 앱이 뜨기 전에 받아 둔다
import './utils/installPrompt.ts';
// 글꼴 Pretendard (PRD 디자인 시스템). 화면에 쓰인 글자 묶음만 내려받는다
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './index.css';

const queryClient = createQueryClient();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <InAppBrowserGate>
          <App />
        </InAppBrowserGate>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);

// 진입 화면은 너무 빨리 스쳐 지나가지 않게 페이지를 연 뒤 최소 0.8초는 보여 준다.
// 시작 화면이 아닌 곳에 닿았는데 아직 체크가 없으면(홈 /에서 로그인이 이어진 경우) 체크를 그린 뒤 걷어 낸다
const splash = document.getElementById('splash');
if (splash) {
  const hide = () => {
    splash.classList.add('hide');
    setTimeout(() => splash.remove(), 300);
  };
  setTimeout(
    () => {
      if (
        window.location.pathname === '/start' ||
        splash.classList.contains('full')
      ) {
        hide();
        return;
      }
      splash.classList.add('full', 'draw');
      setTimeout(hide, 450);
    },
    Math.max(0, 800 - performance.now()),
  );
}
