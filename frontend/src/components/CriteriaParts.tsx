import type { CSSProperties } from 'react';
import { AMENITY_LABEL, type AmenityType } from '../constants/amenity.ts';
import {
  SCORE_ITEM_SHORT,
  SCORE_ITEMS,
  type ScoreItem,
  type Weights,
} from '../constants/score.ts';
import { savedWeights } from '../utils/saved.ts';
import styles from './CriteriaParts.module.css';

const WEIGHT_COLOR: Record<ScoreItem, string> = {
  price: 'var(--color-primary)',
  commute: '#5fdcc0',
  amenity: '#b3efe1',
};

// 중요도 막대. 칸마다 이름과 숫자를 붙인다. 0%인 항목은 뺀다
export function WeightSegments({
  weights,
  className,
}: {
  weights: Weights;
  className?: string;
}) {
  return (
    <span className={className}>
      <span className="sr-only">{savedWeights(weights)}</span>
      <span className={styles.weightBar} aria-hidden="true">
        {SCORE_ITEMS.filter((item) => weights[item] > 0).map((item) => (
          <span
            key={item}
            className={styles.weightSegment}
            style={{ flexGrow: weights[item] } as CSSProperties}
          >
            <i style={{ background: WEIGHT_COLOR[item] }} />
            <span className={styles.weightName}>{SCORE_ITEM_SHORT[item]}</span>
            <b>{weights[item]}%</b>
          </span>
        ))}
      </span>
    </span>
  );
}

// 시설 1~3순위 알약
export function AmenityRankChips({
  amenities,
  className,
}: {
  amenities: AmenityType[];
  className?: string;
}) {
  return (
    <ol
      className={`${styles.amenityChips} ${className ?? ''}`}
      aria-label="시설 순위"
    >
      {amenities.map((type, index) => (
        <li key={type}>
          <span className={styles.rank}>{index + 1}</span>
          {AMENITY_LABEL[type]}
        </li>
      ))}
    </ol>
  );
}
