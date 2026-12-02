import { useSyncExternalStore } from 'react';
import { getSessionStatus, subscribeSession } from '../api/session.ts';

// 로그인 상태: unknown(확인 전) / authenticated / anonymous
export function useSessionStatus() {
  return useSyncExternalStore(subscribeSession, getSessionStatus);
}
