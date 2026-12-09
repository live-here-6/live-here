import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import {
  LOGIN_PROVIDER_LABEL,
  startLogin,
  type LoginProvider,
} from '../api/auth.ts';
import { refreshAccessToken } from '../api/session.ts';
import {
  CircleAlertIcon,
  CircleCheckIcon,
  HourglassIcon,
  GoogleLogo,
  KakaoSymbol,
  LogoMark,
} from '../components/icons.tsx';
import { useSessionStatus } from '../hooks/useSession.ts';
import styles from './StartPage.module.css';

// 시작 화면으로 올 때 함께 넘기는 안내 (S0F 로그인 실패, S0X 세션 만료, S0W 탈퇴 완료)
export type StartNotice =
  | { notice: 'loginFailed'; provider: LoginProvider | null }
  | { notice: 'sessionExpired' }
  | { notice: 'withdrawn' };

function noticeText(state: StartNotice) {
  if (state.notice === 'withdrawn') {
    return '탈퇴했어요.\n나의 기준과 저장한 집을 모두 지웠어요.';
  }
  if (state.notice === 'sessionExpired') {
    return '로그인이 만료됐어요.\n다시 로그인하면 이어서 쓸 수 있어요.';
  }
  const provider = LOGIN_PROVIDER_LABEL[state.provider ?? 'KAKAO'];
  return `${provider} 로그인을 마치지 못했어요.\n다시 시도해 주세요.`;
}

// 첫 진입 연출은 페이지를 연 뒤 한 번만. 로그아웃 등으로 다시 오면 바로 버튼을 보여 준다
let introPlayed = false;

// S0 시작 (+ S0F 로그인 실패, S0X 세션 만료, S0W 탈퇴 완료 안내)
export default function StartPage() {
  const status = useSessionStatus();
  const state = useLocation().state as StartNotice | null;
  const [intro] = useState(() => !introPlayed && !state?.notice);
  useEffect(() => {
    introPlayed = true;
  }, []);

  // 이미 로그인해 있으면(refresh 쿠키가 살아 있으면) 바로 홈으로
  useEffect(() => {
    if (status === 'unknown') void refreshAccessToken();
  }, [status]);

  if (status === 'authenticated') return <Navigate to="/" replace />;

  return (
    <div className={`${styles.screen} ${intro ? styles.intro : ''}`}>
      <main className={styles.body}>
        <div className={styles.brand}>
          <h1 className={styles.logo}>
            <LogoMark width={54} height={47} />
            <span className={styles.name}>여기살각</span>
          </h1>
          <p className={styles.tagline}>
            출퇴근부터 생활 편의까지,{'\n'}나에게 맞춘 입지 점수
          </p>
        </div>
      </main>

      <footer className={styles.footer}>
        {state?.notice && (
          <div className={`${styles.toast} toast-motion`} role="status">
            {state.notice === 'withdrawn' ? (
              <CircleCheckIcon width={16} height={16} />
            ) : state.notice === 'sessionExpired' ? (
              <HourglassIcon width={16} height={16} />
            ) : (
              <CircleAlertIcon width={16} height={16} />
            )}
            <p>{noticeText(state)}</p>
          </div>
        )}
        <button
          type="button"
          className={styles.kakao}
          onClick={() => startLogin('KAKAO')}
        >
          <KakaoSymbol width={18} height={18} />
          카카오로 시작하기
        </button>
        <button
          type="button"
          className={styles.google}
          onClick={() => startLogin('GOOGLE')}
        >
          <GoogleLogo width={18} height={18} />
          Google로 시작하기
        </button>
        <Link to="/sample" className={styles.sample}>
          로그인 전에 샘플 결과 보기
        </Link>
      </footer>
    </div>
  );
}
