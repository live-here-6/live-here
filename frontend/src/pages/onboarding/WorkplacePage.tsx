import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { Workplace } from '../../api/criteria.ts';
import { searchPlaces } from '../../api/places.ts';
import { SearchIcon, SearchXIcon } from '../../components/icons.tsx';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.ts';
import styles from './Onboarding.module.css';
import { useOnboarding } from './onboardingState.ts';
import OnboardingScreen, { SaveExitButton } from './OnboardingScreen.tsx';

// A1 회사 위치 (+ A1E 검색 결과 없음)
export default function WorkplacePage() {
  const navigate = useNavigate();
  const { draft, update, edit, paths } = useOnboarding();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Workplace | null>(null);
  const keyword = useDebouncedValue(query.trim());

  const {
    data: places = [],
    isFetching,
    isError,
  } = useQuery({
    queryKey: ['places', keyword],
    queryFn: () => searchPlaces(keyword),
    enabled: keyword.length > 0,
  });

  const current = selected ?? draft.workplace;
  const selectedLabel = current && (current.buildingName ?? current.address);
  const noResults =
    keyword.length > 0 && !isFetching && !isError && places.length === 0;

  const handleNext = () => {
    if (selected) {
      update({ workplace: selected });
    }
    navigate(paths.BUILDING_TYPE);
  };

  return (
    <OnboardingScreen
      step={1}
      gap={22}
      title="주로 어디로 출근하나요?"
      description="회사 건물명이나 도로명 주소로 검색해 주세요."
      footer={
        <>
          <button
            type="button"
            className={styles.primaryButton}
            disabled={!selectedLabel}
            onClick={handleNext}
          >
            이 위치로 다음
          </button>
          {edit && (
            <SaveExitButton patch={selected ? { workplace: selected } : {}} />
          )}
        </>
      }
    >
      <label className={styles.search}>
        <SearchIcon width={16} height={16} />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="예: 강남파이낸스센터, 테헤란로 152"
          aria-label="회사 위치 검색"
        />
      </label>

      {isError && !isFetching ? (
        <div className={styles.empty} role="alert">
          <SearchXIcon width={28} height={28} />
          <p className={styles.emptyTitle}>검색하지 못했어요</p>
          <p className={styles.emptyText}>잠시 후 다시 시도해 주세요.</p>
        </div>
      ) : noResults ? (
        <div className={styles.empty}>
          <SearchXIcon width={28} height={28} />
          <p className={styles.emptyTitle}>
            &apos;{keyword}&apos; 검색 결과가 없어요
          </p>
          <p className={styles.emptyText}>
            건물명이나 도로명 주소로 다시 찾아보세요. 회사 이름으로는 아직 찾을
            수 없어요.
          </p>
        </div>
      ) : (
        <ul className={styles.results}>
          {places.map((place) => (
            <li key={place.bdMgtSn}>
              <button
                type="button"
                className={styles.result}
                aria-pressed={selected?.bdMgtSn === place.bdMgtSn}
                onClick={() => setSelected(place)}
              >
                <span className={styles.resultTexts}>
                  <span className={styles.resultName}>
                    {place.buildingName ?? place.address}
                  </span>
                  {place.buildingName && (
                    <span className={styles.resultDetail}>{place.address}</span>
                  )}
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
