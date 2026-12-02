import { useQuery } from '@tanstack/react-query';
import { useId, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router';
import { searchHouseLocations } from '../../api/address.ts';
import { getCriteria } from '../../api/criteria.ts';
import {
  ChevronLeftIcon,
  InfoIcon,
  PencilIcon,
} from '../../components/icons.tsx';
import { AREA_BAND_INFO, AREA_BANDS } from '../../constants/area.ts';
import {
  BUILDING_TYPE_LABEL,
  BUILDING_TYPES,
} from '../../constants/building.ts';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.ts';
import {
  AREA_MAX,
  AREA_MIN,
  compareRange,
  CONVERSION_RATE,
  convertedRent,
  formatConvertedRent,
  formatNumber,
  isAreaInRange,
  looksLikePyeong,
  parseManwon,
  toPyeong,
  toSqm,
} from '../../utils/house.ts';
import { CHECK_PATH, missingFields, useCheck } from './checkState.ts';
import styles from './House.module.css';

const TICKS = [10, 50, 100, 150];

// 슬라이더 위치(%): 10㎡이 0%, 150㎡이 100%
const sliderPercent = (sqm: number) =>
  ((sqm - AREA_MIN) / (AREA_MAX - AREA_MIN)) * 100;

// B1 집 확인하기 (+ B1S 크기 구간 선택, E1 입력 확인)
export default function HouseInputPage() {
  const navigate = useNavigate();
  const { draft, update } = useCheck();
  const { data: criteria } = useQuery({
    queryKey: ['criteria'],
    queryFn: getCriteria,
  });

  // 건물 종류는 나의 기준 값으로 미리 고른다
  const buildingType = draft.buildingType ?? criteria?.buildingType ?? null;

  const [query, setQuery] = useState(draft.location?.name ?? '');
  const keyword = useDebouncedValue(query.trim());
  const searching = draft.location === null && keyword.length > 0;
  const { data: suggestions = [] } = useQuery({
    queryKey: ['house-locations', keyword],
    queryFn: () => searchHouseLocations(keyword),
    enabled: searching,
  });

  const [touched, setTouched] = useState({
    location: false,
    deposit: false,
    monthlyRent: false,
  });
  const touch = (field: keyof typeof touched) =>
    setTouched((prev) => ({ ...prev, [field]: true }));

  const [pinNotice, setPinNotice] = useState(false);

  const missing = missingFields(draft);
  const missingCount = missing.length + (buildingType ? 0 : 1);
  const showError = (field: 'location' | 'deposit' | 'monthlyRent') =>
    touched[field] && missing.includes(field);

  const converted =
    draft.deposit !== null && draft.monthlyRent !== null
      ? convertedRent(draft.deposit, draft.monthlyRent)
      : null;

  const handleSubmit = () => {
    if (missingCount > 0 || !buildingType) return;
    update({ buildingType });
    navigate(CHECK_PATH.LOADING);
  };

  return (
    <div className={styles.screen}>
      <header className={styles.nav}>
        <button
          type="button"
          className={styles.back}
          onClick={() => navigate(-1)}
          aria-label="뒤로 가기"
        >
          <ChevronLeftIcon width={22} height={22} />
        </button>
        <span className={styles.navTitle}>집 확인하기</span>
      </header>

      <main className={styles.body}>
        <div className={styles.heading}>
          <h1 className={styles.title}>
            마음에 든 집의{'\n'}조건을 알려주세요
          </h1>
          <p className={styles.subtitle}>
            주소나 건물명까지 넣어 주세요. 동, 호수는 받지 않아요.
          </p>
        </div>

        {/* 위치 */}
        <div className={styles.location}>
          <label className={styles.field}>
            <span className={styles.label}>위치 (주소나 건물명)</span>
            <span
              className={styles.inputRow}
              data-error={showError('location') || undefined}
            >
              <input
                className={styles.input}
                value={query}
                placeholder="주소나 건물명"
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (draft.location) update({ location: null });
                }}
                onBlur={() => touch('location')}
              />
            </span>
          </label>
          {searching && suggestions.length > 0 && (
            <ul className={styles.suggestions} aria-label="위치 검색 결과">
              {suggestions.map((location) => (
                <li key={location.id}>
                  <button
                    type="button"
                    className={styles.suggestion}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      update({ location });
                      setQuery(location.name);
                    }}
                  >
                    <span className={styles.suggestionName}>
                      {location.name}
                    </span>
                    <span className={styles.suggestionDetail}>
                      {location.detail}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {showError('location') && (
            <p className={styles.error}>주소나 건물명을 넣어 주세요</p>
          )}
          <button
            type="button"
            className={styles.link}
            onClick={() => setPinNotice(true)}
          >
            주소를 모르면 지도에서 찍기 ›
          </button>
          {pinNotice && (
            <p className={styles.note}>
              지도에서 찍기는 카카오 지도를 붙인 뒤 열려요.
            </p>
          )}
        </div>

        {/* 건물 종류 */}
        <div className={styles.group}>
          <span className={styles.label} id="building-type-label">
            건물 종류
          </span>
          <div
            className={styles.chips}
            role="radiogroup"
            aria-labelledby="building-type-label"
          >
            {BUILDING_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                role="radio"
                aria-checked={buildingType === type}
                className={styles.chip}
                onClick={() => update({ buildingType: type })}
              >
                {BUILDING_TYPE_LABEL[type]}
              </button>
            ))}
          </div>
        </div>

        {/* 보증금, 월세 */}
        <div className={styles.money}>
          <MoneyField
            label="생각하는 보증금"
            value={draft.deposit}
            error={
              showError('deposit') ? '보증금을 넣어 주세요. 없으면 0' : null
            }
            onChange={(deposit) => update({ deposit })}
            onBlur={() => touch('deposit')}
          />
          <MoneyField
            label="생각하는 월세"
            value={draft.monthlyRent}
            error={
              showError('monthlyRent') ? '월세를 넣어 주세요. 없으면 0' : null
            }
            onChange={(monthlyRent) => update({ monthlyRent })}
            onBlur={() => touch('monthlyRent')}
          />
        </div>

        {/* 전용면적 또는 크기 구간 */}
        {draft.areaMode === 'EXACT' ? <AreaExact /> : <AreaBandPicker />}

        {/* 월세로 치면 */}
        {converted !== null && (
          <section className={styles.converted} aria-live="polite">
            <h2 className={styles.convertedTitle}>
              월세로 치면 {formatConvertedRent(converted)}만원
            </h2>
            <p className={styles.convertedBody}>
              {formatNumber(draft.monthlyRent)}만원 +{' '}
              {formatNumber(draft.deposit)}만원 × {CONVERSION_RATE}% ÷ 12
              {'\n'}
              보증금을 월세로 바꿔 더한 값, 관리비 제외
            </p>
          </section>
        )}
      </main>

      <footer className={styles.footer}>
        <button
          type="button"
          className={styles.primaryButton}
          disabled={missingCount > 0}
          onClick={handleSubmit}
        >
          {missingCount > 0
            ? `빈 칸 ${missingCount}개를 채워 주세요`
            : '내 기준으로 확인하기'}
        </button>
      </footer>
    </div>
  );
}

interface MoneyFieldProps {
  label: string;
  value: number | null;
  error: string | null;
  onChange: (value: number | null) => void;
  onBlur: () => void;
}

// 만원 단위 숫자 칸. 숫자만 받고 쉼표를 붙여 보여 준다
function MoneyField({
  label,
  value,
  error,
  onChange,
  onBlur,
}: MoneyFieldProps) {
  const id = useId();
  return (
    <div className={styles.moneyField}>
      <div className={styles.field}>
        <label className={styles.label} htmlFor={id}>
          {label}
        </label>
        <span className={styles.inputRow} data-error={error ? true : undefined}>
          <input
            id={id}
            className={styles.input}
            inputMode="numeric"
            value={formatNumber(value)}
            aria-invalid={error ? true : undefined}
            onChange={(e) => onChange(parseManwon(e.target.value))}
            onBlur={onBlur}
          />
          <span className={styles.unit}>만원</span>
        </span>
      </div>
      {error && <p className={styles.error}>{error}</p>}
    </div>
  );
}

// 전용면적 직접 입력 (슬라이더 10에서 150㎡, ㎡/평 전환, 숫자 눌러 입력)
function AreaExact() {
  const { draft, update } = useCheck();
  const [editing, setEditing] = useState(false);
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState<
    { kind: 'pyeong'; value: number } | { kind: 'range' } | null
  >(null);

  const sqm = draft.exclusiveArea;
  const isPyeong = draft.unit === 'PYEONG';
  const shown = isPyeong ? toPyeong(sqm) : sqm;
  const unitLabel = isPyeong ? '평' : '㎡';
  const [low, high] = compareRange(sqm);

  const commit = () => {
    setEditing(false);
    const value = Number(typed);
    if (!typed || Number.isNaN(value)) return;
    if (looksLikePyeong(value, draft.unit)) {
      setProblem({ kind: 'pyeong', value });
      return;
    }
    const next = isPyeong ? toSqm(value) : value;
    if (!isAreaInRange(next)) {
      setProblem({ kind: 'range' });
      return;
    }
    setProblem(null);
    update({ exclusiveArea: Math.round(next * 10) / 10 });
  };

  return (
    <div className={styles.area}>
      <div className={styles.areaHeader}>
        <span className={styles.label} id="area-label">
          전용면적 (공급면적 말고 전용)
        </span>
        <div
          className={styles.unitToggle}
          role="radiogroup"
          aria-label="면적 단위"
        >
          {(['SQM', 'PYEONG'] as const).map((unit) => (
            <button
              key={unit}
              type="button"
              role="radio"
              aria-checked={draft.unit === unit}
              className={styles.unitOption}
              onClick={() => update({ unit })}
            >
              {unit === 'SQM' ? '㎡' : '평'}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.areaSlider}>
        <div className={styles.valueRow}>
          {editing ? (
            <span className={styles.valueEdit}>
              <input
                // 숫자를 누르면 바로 입력할 수 있게 한다
                // eslint-disable-next-line jsx-a11y/no-autofocus
                autoFocus
                className={styles.valueInput}
                inputMode="decimal"
                aria-label={`전용면적 (${unitLabel})`}
                value={typed}
                onChange={(e) =>
                  setTyped(e.target.value.replace(/[^\d.]/g, ''))
                }
                onBlur={commit}
                onKeyDown={(e) => e.key === 'Enter' && commit()}
              />
              <span className={styles.valueUnit}>{unitLabel}</span>
            </span>
          ) : (
            <button
              type="button"
              className={styles.value}
              aria-label={`전용면적 ${shown}${unitLabel}, 눌러서 직접 입력`}
              onClick={() => {
                setTyped(String(shown));
                setEditing(true);
              }}
            >
              <span className={styles.valueNumber}>{shown}</span>
              <span className={styles.valueUnit}>{unitLabel}</span>
            </button>
          )}
          <span className={styles.editHint}>
            <PencilIcon width={12} height={12} />
            숫자를 눌러 직접 입력
          </span>
        </div>

        <div className={styles.trackArea}>
          <input
            type="range"
            className={styles.range}
            min={AREA_MIN}
            max={AREA_MAX}
            step={1}
            value={sqm}
            aria-labelledby="area-label"
            aria-valuetext={`${shown}${unitLabel}`}
            style={{ '--fill': `${sliderPercent(sqm)}%` } as CSSProperties}
            onChange={(e) => {
              setProblem(null);
              update({ exclusiveArea: Number(e.target.value) });
            }}
          />
          <div className={styles.ticks} aria-hidden="true">
            {TICKS.map((tick) => (
              <span
                key={tick}
                className={styles.tick}
                style={{ left: `${sliderPercent(tick)}%` }}
              >
                {isPyeong ? Math.round(toPyeong(tick)) : tick}
              </span>
            ))}
          </div>
        </div>
      </div>

      {problem?.kind === 'pyeong' && (
        <p className={styles.warning}>
          {problem.value}㎡는 너무 작아요. 평으로 입력하신 건가요?{' '}
          <button
            type="button"
            className={styles.inlineLink}
            onClick={() => {
              update({ exclusiveArea: toSqm(problem.value), unit: 'PYEONG' });
              setProblem(null);
            }}
          >
            {problem.value}평({toSqm(problem.value)}㎡)으로 바꾸기
          </button>
        </p>
      )}
      {problem?.kind === 'range' && (
        <p className={styles.warning}>
          전용면적은 {AREA_MIN}에서 {AREA_MAX}㎡ 사이로 넣어 주세요.
        </p>
      )}

      <div className={styles.hintRow}>
        <span className={styles.compareHint}>
          <InfoIcon width={12} height={12} />
          전용 {low}~{high}㎡ 집과 비교해요
        </span>
        <button
          type="button"
          className={styles.link}
          onClick={() => update({ areaMode: 'BAND' })}
        >
          잘 모르겠어요 ›
        </button>
      </div>
    </div>
  );
}

// B1S 크기 구간 선택
function AreaBandPicker() {
  const { draft, update } = useCheck();
  const selected = AREA_BAND_INFO[draft.areaBand];

  return (
    <div className={styles.area}>
      <span className={styles.label} id="area-band-label">
        대략 어느 정도 크기인가요?
      </span>
      <div
        className={styles.bands}
        role="radiogroup"
        aria-labelledby="area-band-label"
      >
        {AREA_BANDS.map((band) => {
          const info = AREA_BAND_INFO[band];
          return (
            <button
              key={band}
              type="button"
              role="radio"
              aria-checked={draft.areaBand === band}
              className={styles.band}
              onClick={() => update({ areaBand: band })}
            >
              <span className={styles.bandText}>
                <span className={styles.bandTitle}>{info.title}</span>
                <span className={styles.bandDesc}>{info.description}</span>
              </span>
              <span className={styles.bandSize}>{info.size}</span>
            </button>
          );
        })}
      </div>
      <div className={styles.hintRow}>
        <span className={styles.compareHint}>
          <InfoIcon width={12} height={12} />
          {selected.compare} 전체와 비교해요
        </span>
        <button
          type="button"
          className={styles.link}
          onClick={() => update({ areaMode: 'EXACT' })}
        >
          면적 입력하기 ›
        </button>
      </div>
    </div>
  );
}
