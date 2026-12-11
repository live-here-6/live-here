import { useHome } from '../hooks/useHome.ts';
import { useConfirmHome } from '../hooks/useConfirmHome.tsx';
import StatusScreen from '../components/StatusScreen.tsx';

export default function NotFoundPage() {
  const home = useHome();
  const { askHome, dialog } = useConfirmHome(home);
  return (
    <>
      <StatusScreen
        navTitle="페이지 없음"
        title={'페이지를\n찾을 수 없어요'}
        subtitle="주소가 바뀌었거나 없는 페이지예요."
        primary={{ label: '홈으로', onClick: askHome }}
      />
      {dialog}
    </>
  );
}
