import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  PLACE_TAB_LABEL,
  PLACE_TABS,
  searchPlaces,
  type Place,
  type PlaceTab,
} from '../../api/places.ts';
import { SearchIcon, SearchXIcon } from '../../components/icons.tsx';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.ts';
import styles from './Onboarding.module.css';
import { ONBOARDING_PATH, useOnboarding } from './onboardingState.ts';
import OnboardingScreen from './OnboardingScreen.tsx';

// A1 회사 위치 (+ A1E 검색 결과 없음)
export default function WorkplacePage() {
  const navigate = useNavigate();
  const { draft, update } = useOnboarding();
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<PlaceTab>('ALL');
  const [selected, setSelected] = useState<Place | null>(null);
  const keyword = useDebouncedValue(query.trim());

  const { data: places = [], isFetching } = useQuery({
    queryKey: ['places', keyword, tab],
    queryFn: () => searchPlaces(keyword, tab),
    enabled: keyword.length > 0,
  });

  const selectedLabel =
    selected?.label ??
    draft.workplace?.buildingName ??
    draft.workplace?.address;
  const noResults = keyword.length > 0 && !isFetching && places.length === 0;

  const handleNext = () => {
    if (selected) {
      update({
        workplace: {
          address: selected.address,
          buildingName: selected.buildingName,
          bdMgtSn: selected.bdMgtSn,
        },
      });
    }
    navigate(ONBOARDING_PATH.BUILDING_TYPE);
  };

  return (
    <OnboardingScreen
      step={1}
      gap={22}
      title="주로 어디로 출근하나요?"
      description="회사 이름이나 가까운 역을 검색해 주세요."
      footer={
        <button
          type="button"
          className={styles.primaryButton}
          disabled={!selectedLabel}
          onClick={handleNext}
        >
          이 위치로 다음
        </button>
      }
    >
      <label className={styles.search}>
        <SearchIcon width={16} height={16} />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="회사, 역 이름, 주소"
          aria-label="회사 위치 검색"
        />
      </label>

      <div className={styles.tabs} role="tablist">
        {PLACE_TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            className={styles.tab}
            onClick={() => setTab(t)}
          >
            {PLACE_TAB_LABEL[t]}
          </button>
        ))}
      </div>

      {noResults ? (
        <div className={styles.empty}>
          <SearchXIcon width={28} height={28} />
          <p className={styles.emptyTitle}>
            &apos;{keyword}&apos; 검색 결과가 없어요
          </p>
          <p className={styles.emptyText}>
            회사 이름, 역 이름, 도로명 주소로 다시 찾아보세요.
          </p>
        </div>
      ) : (
        <ul className={styles.results}>
          {places.map((place) => (
            <li key={place.id}>
              <button
                type="button"
                className={styles.result}
                aria-pressed={selected?.id === place.id}
                onClick={() => setSelected(place)}
              >
                <span className={styles.resultTexts}>
                  <span className={styles.resultName}>{place.name}</span>
                  <span className={styles.resultDetail}>{place.detail}</span>
                </span>
                <span className={styles.resultAction}>선택</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {selectedLabel && (
        <p className={styles.selectedHint}>
          <span>선택한 위치</span>
          <span>{selectedLabel}</span>
        </p>
      )}
    </OnboardingScreen>
  );
}
