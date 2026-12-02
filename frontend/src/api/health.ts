import { request } from './client.ts';

export function getHealth() {
  return request<string>('/api/health');
}
