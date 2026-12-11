import { Component, type ErrorInfo, type ReactNode } from 'react';
import StatusScreen from './StatusScreen.tsx';
import DiscardDialog from './DiscardDialog.tsx';

interface State {
  failed: boolean;
  confirming: boolean;
}

// 화면을 그리다 오류가 나면 흰 화면 대신 안내를 보여 준다.
// 홈으로는 새로 불러와서 꼬인 상태를 모두 비운다
export default class ErrorBoundary extends Component<
  { children: ReactNode },
  State
> {
  state: State = { failed: false, confirming: false };

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <>
        <StatusScreen
          navTitle="오류"
          title={'문제가 생겨\n화면을 보여 주지 못했어요'}
          subtitle="잠시 후 다시 시도해 주세요."
          secondary={{
            label: '다시 시도',
            onClick: () => window.location.reload(),
          }}
          primary={{
            label: '홈으로',
            onClick: () => this.setState({ confirming: true }),
          }}
        />
        {this.state.confirming && (
          <DiscardDialog
            hasInput={false}
            onCancel={() => this.setState({ confirming: false })}
            onConfirm={() => window.location.assign('/')}
          />
        )}
      </>
    );
  }
}
