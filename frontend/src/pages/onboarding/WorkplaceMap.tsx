import { useEffect, useRef, useState } from 'react';
import { addressToCoord, loadKakaoMaps } from '../../api/kakaoMap.ts';
import { PinMark } from '../check/PinPage.tsx';
import styles from './Onboarding.module.css';

// 고른 회사 자리를 눈으로 확인하는 작은 지도 (A1). 보기만 하고 움직이거나 핀을 옮길 수 없다.
// 좌표는 화면에서만 쓰고 저장하지 않는다 (카카오 정책). 고른 곳이 바뀌면 key로 새로 그린다
// 카카오가 이 주소를 못 찾으면 onNotFound로 알린다. 저장하면 출퇴근을 계산할 수 없는 주소다
export default function WorkplaceMap({
  address,
  onNotFound,
}: {
  address: string;
  onNotFound: (address: string) => void;
}) {
  const element = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>(
    'loading',
  );

  useEffect(() => {
    let cancelled = false;
    // 행안부 주소 끝의 "(역삼동)" 같은 참고 항목은 카카오 주소 검색에 넣지 않는다
    Promise.all([
      loadKakaoMaps(),
      addressToCoord(address.replace(/\s*\(.*\)$/, '')),
    ])
      .then(([maps, coord]) => {
        if (cancelled || !element.current) return;
        if (!coord) {
          setStatus('failed');
          onNotFound(address);
          return;
        }
        new maps.Map(element.current, {
          center: new maps.LatLng(coord.lat, coord.lng),
          level: 4,
        });
        setStatus('ready');
      })
      .catch(() => !cancelled && setStatus('failed'));
    return () => {
      cancelled = true;
    };
  }, [address, onNotFound]);

  // 지도를 못 그리면 자리만 차지하지 않게 통째로 뺀다 (고른 이름과 주소는 그대로 보인다)
  if (status === 'failed') return null;
  return (
    <div
      className={`${styles.workplaceMap} ${status === 'loading' ? 'skeleton' : ''}`}
      data-ready={status === 'ready' || undefined}
      aria-hidden="true"
    >
      <div ref={element} className={styles.workplaceMapCanvas} />
      {status === 'ready' && <PinMark className={styles.workplaceMapPin} />}
    </div>
  );
}
