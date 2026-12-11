import { useEffect, useState, type ReactNode } from 'react';
import {
  currentInApp,
  IN_APP_NAMES,
  openInExternalBrowser,
  stayInApp,
} from '../utils/inAppBrowser.ts';
import { showToast } from '../hooks/useToast.ts';
import StatusScreen from './StatusScreen.tsx';
import ToastHost from './ToastHost.tsx';

const TRIED_KEY = 'inAppBrowser.tried';

// 카카오톡 같은 앱 안에서 링크를 열면 크롬이나 사파리로 다시 연다.
// 열 수 없거나(아이폰의 네이버, 인스타그램 등) 열리지 않았을 때를 위해 안내 화면을 대신 보여 준다
export default function InAppBrowserGate({
  children,
}: {
  children: ReactNode;
}) {
  const [kind, setKind] = useState(currentInApp);

  useEffect(() => {
    if (!kind || sessionStorage.getItem(TRIED_KEY)) return;
    // 처음 한 번만 저절로 넘긴다 (돌아왔을 때 다시 넘기며 맴돌지 않게)
    sessionStorage.setItem(TRIED_KEY, '1');
    openInExternalBrowser(kind);
  }, [kind]);

  if (!kind) return children;

  const app = IN_APP_NAMES[kind];
  const stay = {
    label: '여기서 계속 보기',
    onClick: () => {
      stayInApp();
      setKind(null);
    },
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast('주소를 복사했어요');
    } catch {
      showToast('주소를 복사하지 못했어요');
    }
  };

  // 앱이 바깥 브라우저 열기를 막아 둔 경우: 메뉴에서 여는 법과 주소 복사
  if (!openableOutside(kind)) {
    return (
      <>
        <ToastHost />
        <StatusScreen
          navTitle="여기살각"
          title={'브라우저에서\n열어 주세요'}
          subtitle={`${app} 안에서는 구글 로그인이 막혀 있어요. 오른쪽 위나 아래의 메뉴(⋯)에서 "다른 브라우저로 열기"를 누르거나, 주소를 복사해 사파리나 크롬에 붙여 넣어 주세요.`}
          primary={{ label: '주소 복사', onClick: copy }}
          secondary={stay}
        />
      </>
    );
  }

  return (
    <StatusScreen
      navTitle="여기살각"
      title={'브라우저로\n열었어요'}
      subtitle={`${app} 안에서는 로그인이 잘 안 될 수 있어서 크롬이나 사파리로 열었어요. 열리지 않았다면 아래 버튼을 눌러 주세요.`}
      primary={{
        label: '브라우저로 열기',
        onClick: () => openInExternalBrowser(kind),
      }}
      secondary={stay}
    />
  );
}

function openableOutside(kind: NonNullable<ReturnType<typeof currentInApp>>) {
  if (kind === 'kakao' || kind === 'line') return true;
  return /Android/i.test(navigator.userAgent);
}
