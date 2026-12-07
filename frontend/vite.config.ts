import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // 개발 중에는 /api 요청을 로컬 백엔드(8080)로 넘긴다 (12/2 CORS 결정: 개발은 Vite 프록시).
    // 소셜 로그인 시작(/oauth2)과 제공자 콜백(/login/oauth2)도 넘겨서, 로그인과 refresh 쿠키가
    // 모두 같은 주소(localhost:5173)에서 이뤄지게 한다. 카카오, 구글 콘솔의 리다이렉트 주소는
    // http://localhost:5173/login/oauth2/code/{kakao|google} 이어야 한다 (이슈 #44 확인 필요 1)
    // changeOrigin: true를 넣지 말 것. Host가 8080으로 바뀌어 리다이렉트 주소가 어긋나고 로그인이 깨진다
    proxy: {
      '/api': { target: 'http://localhost:8080', changeOrigin: false },
      '/oauth2': { target: 'http://localhost:8080', changeOrigin: false },
      '/login/oauth2': { target: 'http://localhost:8080', changeOrigin: false },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/setupTests.js',
  },
});
