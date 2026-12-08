import { useState } from 'react';
import CountUpScore from '../../components/CountUpScore.tsx';
import { useNavigate } from 'react-router';
import { workplaceName, type Criteria } from '../../api/criteria.ts';
import type {
  Amenities,
  Commute,
  PriceEvaluation,
} from '../../api/evaluation.ts';
import type { NeighborhoodCandidate } from '../../api/neighborhood.ts';
import { InfoIcon } from '../../components/icons.tsx';
import { AREA_BAND_INFO } from '../../constants/area.ts';
import {
  SCORE_ITEM_LABEL,
  type ItemScores,
  type Weights,
} from '../../constants/score.ts';
import { VERDICT_LABEL, type Verdict } from '../../constants/verdict.ts';
import {
  amenityBasis,
  amenityTitle,
  formatRadius,
  manwon,
  placeBasis,
  placeTitle,
  priceBasis,
  priceTitle,
  reasonLine,
  scoreTone,
  transferText,
  usedWeights,
  weightsText,
  withAnd,
} from '../../utils/result.ts';
import { calculateScore, type ScoreResult } from '../../utils/score.ts';
import type { ShareInput } from '../../utils/share.ts';
import { CHECK_PATH, useCheck, type CheckRequest } from './checkState.ts';
import ResultNav from './ResultNav.tsx';
import styles from './Result.module.css';
import ResultSheets, { type SheetKind } from './ResultSheets.tsx';
import SaveResult from './SaveResult.tsx';

// 판정에 필요한 최소 거래 수 (API 명세: 500m → 1km, 5건 이상이어야 보통 가격)
const MIN_DEALS = 5;

export interface ResultData {
  check: CheckRequest;
  criteria: Criteria;
  price: PriceEvaluation;
  commute: Commute;
  // 시설을 고르지 않았거나(B3N) 찾지 못했으면 null
  amenities: Amenities | null;
  // 시설을 골랐는데 찾지 못함. 생활 시설을 빼고 계산한다
  amenityFailed: boolean;
  scores: ItemScores;
}

interface Props extends ResultData {
  // 서버가 나의 기준 비중으로 계산한 총점과 판정. 계산할 항목이 없으면 null
  serverResult: ScoreResult | null;
  // 결과 화면에서 중요도를 바꿨으면 true. 그때는 받은 항목 점수로 다시 계산한다
  customWeights: boolean;
  weights: Weights;
  onChangeWeights: (weights: Weights) => void;
  onBack: () => void;
  onExit: () => void;
  // 주변 가격을 여는 동안 숨겨 둔다. 그동안 휴대폰 뒤로 가기는 주변 가격이 받는다
  hidden?: boolean;
  // C1 주변 가격 지도. C4 대안 동네 리포트에는 없다
  onOpenNearby?: () => void;
  // C3 더 나은 동네. 고민각, 패스각일 때만 주 버튼으로 보여 준다 (PRD FR-RC-01, 와이어프레임 B3)
  onOpenNeighborhoods?: () => void;
  // C4 대안 동네 리포트: 동 중심 기준이라 저장하지 않고 B1에서 실제 집 주소로 다시 확인하게 한다.
  // 가격 칸은 C3 카드(candidate)의 가격 비교를 그대로 보여 준다
  alternative?: { candidate: NeighborhoodCandidate; onFindHouse: () => void };
}

// B3 확인 결과 (+ B3A 크기 구간, B3R 범위 넓힘, B3N 시설 미선택), 가격 자료가 부족하면 E2
export default function ResultReport(props: Props) {
  const { check, price, scores, weights, onBack, onExit } = props;
  const [sheet, setSheet] = useState<SheetKind | null>(null);
  const [exiting, setExiting] = useState(false);
  const result = props.customWeights
    ? calculateScore(scores, weights)
    : props.serverResult;
  const used = usedWeights(scores, weights);
  const saveProps = {
    check,
    criteria: props.criteria,
    weights,
    customWeights: props.customWeights,
    exiting,
    onAskExit: () => setExiting(true),
    onCancelExit: () => setExiting(false),
    onExit,
    hidden: props.hidden ?? false,
  };
  const { alternative } = props;
  // C4는 저장할 결과가 없어 묻지 않고 나간다
  const askExit = alternative ? onExit : () => setExiting(true);
  const navTitle = alternative ? '대안 동네 리포트' : '확인 결과';
  const backLabel = alternative ? '더 나은 동네로 돌아가기' : undefined;
  // C4는 동 중심 기준이라 실제 집 결과가 아니어서 공유하지 않는다
  const share: ShareInput | undefined = alternative
    ? undefined
    : {
        name: check.buildingName ?? placeTitle(check),
        result,
        deposit: check.deposit,
        monthlyRent: check.monthlyRent,
        workplace: workplaceName(props.criteria.workplace),
        price,
        commute: props.commute,
        amenities: props.amenities,
      };

  const sheets = (
    <ResultSheets
      kind={sheet}
      data={props}
      weights={weights}
      onOpen={setSheet}
      onClose={() => setSheet(null)}
      onApplyWeights={(next) => {
        props.onChangeWeights(next);
        setSheet(null);
      }}
    />
  );

  // E2 자료 부족: 가격 점수는 빼고 남은 항목으로 판정한다 (12/1 결정)
  if (scores.price === null) {
    const usedNames = used.map(({ item }) => SCORE_ITEM_LABEL[item]);
    const lastName = usedNames.at(-1);
    const usedText =
      usedNames.length > 1
        ? `${usedNames.slice(0, -1).map(withAnd).join(' ')} ${lastName}`
        : lastName;
    return (
      <div className={styles.screen}>
        <ResultNav
          title="자료 부족"
          onBack={onBack}
          onExit={askExit}
          backLabel={backLabel}
          share={share}
        />
        <main className={styles.message}>
          <div className={styles.heading}>
            <h1 className={styles.title}>
              가격을 판단할 만큼의 자료가{'\n'}아직 충분하지 않아요
            </h1>
            <p className={styles.subtitle}>
              비슷한 조건의 거래가 적어 가격 점수를 빼고 평가했어요.
            </p>
          </div>
          <div className={styles.count}>
            <span className={styles.countLabel}>비교 가능한 거래</span>
            <strong className={styles.countValue}>{price.dealCount}건</strong>
            <span className={styles.countDetail}>
              반경 {formatRadius(price.radiusMeters)} {price.dealCount}건 (최소{' '}
              {MIN_DEALS}건 필요)
            </span>
          </div>
          <hr className={styles.divider} />
          {result ? (
            <div className={styles.shortageVerdict}>
              <div className={styles.scoreRow}>
                <VerdictWord verdict={result.verdict} />
                <strong
                  className={styles.shortageScore}
                  data-verdict={result.verdict}
                >
                  <CountUpScore value={result.displayScore} />점
                </strong>
              </div>
              <p className={styles.shortageText}>
                {usedText}만으로 계산했어요.
                {used.length > 1 &&
                  ` 중요도는 ${weightsText(used)}로 다시 맞췄어요.`}
              </p>
            </div>
          ) : (
            <p className={styles.shortageText}>
              판정할 수 있는 항목이 없어 점수를 내지 않았어요.
            </p>
          )}
        </main>
        <footer className={styles.footer}>
          {alternative ? (
            <FindHouseButton onClick={alternative.onFindHouse} />
          ) : (
            <SaveResult {...saveProps}>
              <button
                type="button"
                className={styles.secondary}
                onClick={onBack}
              >
                위치, 조건 수정
              </button>
            </SaveResult>
          )}
        </footer>
        {sheets}
      </div>
    );
  }

  return (
    <div className={styles.screen}>
      <ResultNav
        title={navTitle}
        onBack={onBack}
        onExit={askExit}
        backLabel={backLabel}
        share={share}
      />
      <main className={styles.body}>
        <section className={styles.verdict} aria-label="판정">
          <h1 className={styles.place}>{placeTitle(check)}</h1>
          <p className={styles.basis}>{placeBasis(check)}</p>
          {result && (
            <div className={styles.scoreRow}>
              <VerdictWord verdict={result.verdict} />
              <strong
                className={styles.totalScore}
                data-verdict={result.verdict}
              >
                <CountUpScore value={result.displayScore} />점
              </strong>
            </div>
          )}
          <p className={styles.reason}>{reasonLine(scores)}</p>
          <div className={styles.weightsRow}>
            <span className={styles.weightsText}>
              {weightsLine(props, used)}
              <button
                type="button"
                className={styles.infoButton}
                aria-label="판정 안내"
                onClick={() => setSheet('verdict')}
              >
                <InfoIcon width={12} height={12} />
              </button>
            </span>
            <button
              type="button"
              className={styles.weightsLink}
              onClick={() => setSheet('weights')}
            >
              중요도 바꿔 보기 ›
            </button>
          </div>
        </section>

        {alternative && (
          <div className={styles.banner}>
            <strong className={styles.bannerTitle}>
              동 중심 기준으로 확인했어요
            </strong>
            <p className={styles.bannerText}>
              가격은 이 동네 보통 가격을 지금 내는 금액과 비교했고, 출퇴근과
              생활 시설은 동 중심에서 확인했어요. 실제 집은 가격과 위치에 따라
              점수가 달라질 수 있어요.
            </p>
          </div>
        )}
        <Banners {...props} />

        <div className={styles.cards}>
          {alternative ? (
            <DongPriceCard
              candidate={alternative.candidate}
              inputConvertedRent={price.inputConvertedRent}
            />
          ) : (
            <PriceCard {...props} onInfo={() => setSheet('price')} />
          )}
          <CommuteCard {...props} onInfo={() => setSheet('commute')} />
          {props.amenities ? (
            <AmenityCard
              amenities={props.amenities}
              onInfo={() => setSheet('amenity')}
            />
          ) : props.amenityFailed ? (
            <Card
              tag="생활 시설"
              title="생활 시설 정보를 찾지 못했어요"
              lines="생활 시설은 빼고 계산했어요"
              score={null}
            />
          ) : (
            <p className={styles.noAmenity}>생활 시설은 고르지 않았어요.</p>
          )}
        </div>

        <p className={styles.source}>
          실거래 국토교통부, 출퇴근과 시설 카카오맵 기준.
        </p>
      </main>

      <footer className={styles.footer}>
        {alternative ? (
          <FindHouseButton onClick={alternative.onFindHouse} />
        ) : (
          <SaveResult
            {...saveProps}
            primary={
              props.onOpenNeighborhoods &&
              result &&
              result.verdict !== 'GOOD' && (
                <button
                  type="button"
                  className={styles.primary}
                  onClick={props.onOpenNeighborhoods}
                >
                  더 나은 동네 보기
                </button>
              )
            }
          >
            <button
              type="button"
              className={styles.secondary}
              onClick={props.onOpenNearby}
            >
              주변 거래 지도 보기
            </button>
          </SaveResult>
        )}
      </footer>
      {sheets}
    </div>
  );
}

// C4: 동 중심 좌표는 실제 집이 아니라 저장 대신 B1로 보낸다
function FindHouseButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className={styles.primary} onClick={onClick}>
      이 동네에서 집 확인하기
    </button>
  );
}

// 가격 40%, 출퇴근 35%, 생활 25%. 빠진 항목이 있으면 남은 비중으로 다시 나눈 값과 이유
function weightsLine(
  { amenities, amenityFailed, commute }: Props,
  used: ReturnType<typeof usedWeights>,
): string {
  const text = weightsText(used);
  if (amenityFailed) return `생활 시설 정보를 찾지 못해 ${text}로 계산`;
  if (!amenities) return `생활 시설을 고르지 않아 ${text}로 계산`;
  if (commute.commuteScore === null) {
    return `출퇴근 경로를 찾지 못해 ${text}로 계산`;
  }
  return text;
}

export function VerdictWord({ verdict }: { verdict: Verdict }) {
  return (
    <span className={styles.verdictWord} data-verdict={verdict}>
      <span className={styles.verdictDot} aria-hidden="true" />
      {VERDICT_LABEL[verdict]}
    </span>
  );
}

// 신뢰도를 낮추는 상황 안내 (B3A 크기 구간, B3R 범위 넓힘)
function Banners({ check, price, alternative }: Props) {
  const navigate = useNavigate();
  const { update } = useCheck();
  return (
    <>
      {check.areaBand && (
        <div className={styles.banner}>
          <strong className={styles.bannerTitle}>
            대략적인 크기로 비교했어요
          </strong>
          <p className={styles.bannerText}>
            전용면적을 몰라 {AREA_BAND_INFO[check.areaBand].range} 구간 전체와
            비교했어요. 신뢰도: 보통
          </p>
          <button
            type="button"
            className={styles.bannerLink}
            onClick={() => {
              update({ areaMode: 'EXACT' });
              navigate(CHECK_PATH.INPUT);
            }}
          >
            전용면적 넣고 다시 보기 ›
          </button>
        </div>
      )}
      {!alternative && <RadiusBanner price={price} />}
    </>
  );
}

// B3R 범위 넓힘 안내. 저장한 집 다시 확인(H3)에서도 쓴다
export function RadiusBanner({ price }: { price: PriceEvaluation }) {
  if (price.radiusMeters <= 500) return null;
  return (
    <div className={styles.banner}>
      <strong className={styles.bannerTitle}>
        비교 범위를 {formatRadius(price.radiusMeters)}로 넓혔어요
      </strong>
      <p className={styles.bannerText}>
        반경 500m 안의 비슷한 거래가 {MIN_DEALS}건보다 적어{' '}
        {formatRadius(price.radiusMeters)}까지 넓혀 {price.dealCount}건과
        비교했어요.
      </p>
    </div>
  );
}

interface CardProps {
  tag: string;
  title: string;
  lines: string;
  score: number | null;
  // 없으면 안내 버튼을 숨긴다
  onInfo?: () => void;
}

export function Card({ tag, title, lines, score, onInfo }: CardProps) {
  return (
    <article className={styles.card} aria-label={tag}>
      <div className={styles.cardTag}>
        {tag}
        {onInfo && (
          <button
            type="button"
            className={styles.infoButton}
            aria-label={`${tag} 점수 안내`}
            onClick={onInfo}
          >
            <InfoIcon width={14} height={14} />
          </button>
        )}
      </div>
      <h2 className={styles.cardTitle}>{title}</h2>
      <div className={styles.cardBottom}>
        <p className={styles.cardLines}>{lines}</p>
        {score !== null && (
          <span className={styles.cardScore} data-tone={scoreTone(score)}>
            <strong>
              <CountUpScore value={score} />
            </strong>
            점
          </span>
        )}
      </div>
    </article>
  );
}

function PriceCard({ price, check, onInfo }: Props & { onInfo: () => void }) {
  // E2가 아닐 때만 그리므로 보통 가격과 차이가 있다
  const { diffRate, medianConvertedRent, priceScore } = price;
  if (diffRate === null || medianConvertedRent === null) return null;
  return (
    <Card
      tag="가격"
      title={priceTitle(diffRate)}
      lines={`월세로 치면 ${manwon(price.inputConvertedRent)}, 보통 가격 ${manwon(medianConvertedRent)}\n${priceBasis(price, check.buildingType)}`}
      score={priceScore}
      onInfo={onInfo}
    />
  );
}

// C4 가격 칸: C3 카드와 같은 비교 (그 동 보통 가격 vs 지금 내는 금액)
function DongPriceCard({
  candidate,
  inputConvertedRent,
}: {
  candidate: NeighborhoodCandidate;
  inputConvertedRent: number;
}) {
  return (
    <Card
      tag="가격"
      title={dongPriceTitle(candidate.priceDiffRate)}
      lines={`보통 가격 ${manwon(candidate.medianConvertedRent)}, 지금 월세로 치면 ${manwon(inputConvertedRent)}\n최근 1년, ${candidate.dongName} 거래 ${candidate.dealCount}건 기준`}
      score={candidate.priceScore}
    />
  );
}

function dongPriceTitle(diffRate: number | null): string {
  if (diffRate === null) return '지금 금액과 비교하지 못했어요';
  const rate = Math.round(Math.abs(diffRate));
  if (rate === 0) return '보통 가격이 지금과 비슷해요';
  return `보통 가격이 지금보다 ${rate}% ${diffRate < 0 ? '저렴해요' : '비싸요'}`;
}

function CommuteCard({
  commute,
  criteria,
  onInfo,
}: Props & { onInfo: () => void }) {
  const { totalMinutes, walkMinutes, transferCount, commuteScore } = commute;
  if (totalMinutes === null) {
    return (
      <Card
        tag="출퇴근"
        title="출퇴근 경로를 찾지 못했어요"
        lines="출퇴근은 빼고 계산했어요"
        score={null}
        onInfo={onInfo}
      />
    );
  }
  return (
    <Card
      tag="출퇴근"
      title={`${workplaceName(criteria.workplace)}까지 ${totalMinutes}분`}
      lines={`도보 ${walkMinutes ?? 0}분, ${transferText(transferCount ?? 0)}, 대중교통 기준`}
      score={commuteScore}
      onInfo={onInfo}
    />
  );
}

function AmenityCard({
  amenities,
  onInfo,
}: {
  amenities: Amenities;
  onInfo: () => void;
}) {
  return (
    <Card
      tag="생활 시설"
      title={amenityTitle(amenities.items)}
      lines={amenityBasis(amenities.items)}
      score={amenities.amenityScore}
      onInfo={onInfo}
    />
  );
}
