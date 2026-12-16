import http from 'k6/http';
import { check, sleep } from 'k6';
import exec from 'k6/execution';
import { Rate, Trend } from 'k6/metrics';

// Mac의 로컬 앱 또는 SSH 터널만 사용한다. 운영 도메인은 받지 않는다.
const baseUrl = 'http://host.docker.internal:18080';
const vus = Number(__ENV.VUS || '1');
if (![1, 10, 30, 50].includes(vus)) {
  throw new Error('VUS는 1(한 건 확인), 10, 30, 50 중에서 선택하세요.');
}

const duration = new Trend('evaluation_duration', true);
const failures = new Rate('evaluation_failed');
const body = JSON.stringify({
  lat: 37.5665, lng: 126.978, buildingType: 'OFFICETEL',
  deposit: 1000, monthlyRent: 52, exclusiveArea: 24,
});
const params = {
  headers: {
    Authorization: 'Bearer ' + __ENV.ACCESS_TOKEN,
    'Content-Type': 'application/json',
  },
  redirects: 0,
  timeout: '10s',
};

export const options = {
  // 각 구간이 끝나면 서버 상태를 보고 다음 단계를 별도로 실행한다.
  ...(vus === 1 ? { vus, iterations: 1 } : { vus, duration: '1m' }),
  thresholds: {
    evaluation_failed: [{ threshold: 'rate<0.05', abortOnFail: true }],
  },
};

export function setup() {
  if (!__ENV.ACCESS_TOKEN) exec.test.abort('테스트 계정의 ACCESS_TOKEN이 필요합니다.');
  const marker = http.get(baseUrl + '/api/load-test', params);
  if (marker.status !== 200 || marker.body !== 'load-test') {
    exec.test.abort('테스트 프로필과 인증을 확인하세요. HTTP ' + marker.status);
  }
}

export default function () {
  const response = http.post(baseUrl + '/api/evaluations', body, params);
  let result;
  if (response.status === 200) {
    try {
      result = response.json();
    } catch {
      exec.test.abort('평가 응답이 JSON 형식이 아닙니다.');
    }
  }
  const valid = check(result, {
    '집 평가 성공': (data) => typeof data?.displayScore === 'number'
      && data.commute?.totalMinutes === 30
      && data.amenity?.items?.[0]?.nearestWalkMinutes === 7,
  });
  failures.add(!valid);
  // 프로필 확인 요청과 실패 응답은 평가 성공 건의 p95에서 제외한다.
  if (valid) duration.add(response.timings.duration);
  if (!valid && response.status > 0 && response.status < 500) {
    exec.test.abort('인증, 호출 한도, 내 기준 및 모의 응답을 확인하세요. HTTP ' + response.status);
  }
  if (vus > 1) sleep(0.2);
}
