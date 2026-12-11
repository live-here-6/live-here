import { useHome } from '../hooks/useHome.ts';
import StatusScreen from '../components/StatusScreen.tsx';

// 지울 입력이 없는 화면이라 홈 확인창 없이 바로 홈으로 간다
export default function NotFoundPage() {
  const home = useHome();
  return (
    <StatusScreen
      navTitle="페이지 없음"
      title={'페이지를\n찾을 수 없어요'}
      subtitle="주소가 바뀌었거나 없는 페이지예요."
      primary={{ label: '홈으로', onClick: home }}
    />
  );
}
