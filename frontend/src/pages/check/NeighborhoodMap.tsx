import { useQuery } from '@tanstack/react-query';
import { USE_MOCK } from '../../api/mock.ts';
import { getNearbyPrices, type AmenityItem } from '../../api/evaluation.ts';
import { useConfirmHome } from '../../hooks/useConfirmHome.tsx';
import type { CheckRequest } from './checkState.ts';
import NearbyPrices from './NearbyPrices.tsx';
import ResultNav from './ResultNav.tsx';
import styles from './Result.module.css';

export default function NeighborhoodMap({
  check,
  places,
  onBack,
  onExit,
  toSaved,
}: {
  check: CheckRequest;
  places: AmenityItem[];
  onBack: () => void;
  onExit: () => void;
  toSaved: boolean;
}) {
  const home = useConfirmHome(onExit, toSaved);
  const price = useQuery({
    queryKey: ['neighborhood-map-prices', USE_MOCK, check],
    queryFn: () => getNearbyPrices(check),
  });
  return (
    <>
      {price.data ? (
        <NearbyPrices
          check={check}
          price={price.data}
          places={places}
          neighborhoodName={check.dongName}
          dealLabel={USE_MOCK ? '예시 거래' : undefined}
          geocode={
            USE_MOCK
              ? async (address) => {
                  const addresses = [
                    ...new Set(price.data.deals.map((deal) => deal.address)),
                  ];
                  const index = addresses.indexOf(address);
                  if (index < 0) return null;
                  const angle = (index * 2 * Math.PI) / addresses.length;
                  return {
                    lat: check.lat + Math.cos(angle) * 0.002,
                    lng: check.lng + Math.sin(angle) * 0.0025,
                  };
                }
              : undefined
          }
          onBack={onBack}
          onHome={home.askHome}
        />
      ) : (
        <div className={styles.screen}>
          <ResultNav
            title="동네 실거래 지도"
            onBack={onBack}
            onExit={home.askHome}
          />
          <main className={styles.message}>
            <p role={price.isError ? 'alert' : 'status'}>
              {price.isError
                ? '주변 거래를 불러오지 못했어요.'
                : '동네 기준 위치 주변의 거래를 찾고 있어요.'}
            </p>
            {price.isError && (
              <button
                type="button"
                className={styles.secondary}
                onClick={() => void price.refetch()}
              >
                다시 시도
              </button>
            )}
          </main>
        </div>
      )}
      {home.dialog}
    </>
  );
}
