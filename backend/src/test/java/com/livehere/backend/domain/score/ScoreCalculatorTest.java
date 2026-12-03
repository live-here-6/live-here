package com.livehere.backend.domain.score;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.livehere.backend.domain.score.ScoreCalculator.TotalScore;
import com.livehere.backend.global.common.enums.Verdict;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;

// 기대값은 노션 점수 안내 문서와 API 명세 공통 예시표
class ScoreCalculatorTest {

    @Test
    void priceScore() {
        assertThat(ScoreCalculator.priceScore(-15)).isEqualTo(100);
        assertThat(ScoreCalculator.priceScore(-10)).isEqualTo(100);
        assertThat(ScoreCalculator.priceScore(-5)).isEqualTo(90);
        assertThat(ScoreCalculator.priceScore(0)).isEqualTo(80);
        assertThat(ScoreCalculator.priceScore(8.0)).isEqualTo(56);
        assertThat(ScoreCalculator.priceScore(20)).isEqualTo(20);
        assertThat(ScoreCalculator.priceScore(35)).isZero();
    }

    @Test
    void priceScoreUsesDiffRateRoundedToOneDecimal() {
        // 1.16% → 1.2% → 76.4 → 76 (반올림 전 값으로 계산하면 76.52 → 77)
        assertThat(ScoreCalculator.priceScore(1.16)).isEqualTo(76);
    }

    @Test
    void commuteScore() {
        assertThat(ScoreCalculator.commuteScore(15)).isEqualTo(100);
        assertThat(ScoreCalculator.commuteScore(32)).isEqualTo(87);
        assertThat(ScoreCalculator.commuteScore(38)).isEqualTo(79);
        assertThat(ScoreCalculator.commuteScore(60)).isEqualTo(40);
        assertThat(ScoreCalculator.commuteScore(120)).isZero();
    }

    @Test
    void facilityScoreRoundsHalfUp() {
        assertThat(ScoreCalculator.facilityScore(4)).isEqualTo(96);
        assertThat(ScoreCalculator.facilityScore(7)).isEqualTo(83);
        assertThat(ScoreCalculator.facilityScore(13)).isEqualTo(52);
        // 15분 40, 25분 0 사이: 17분 = 32
        assertThat(ScoreCalculator.facilityScore(17)).isEqualTo(32);
        assertThat(ScoreCalculator.facilityScore(25)).isZero();
        assertThat(ScoreCalculator.facilityScore(null)).isZero();
    }

    @Test
    void halfwayBetweenFallingPointsRoundsUp() {
        // 가격 +2.5% = 80 - 7.5 = 72.5 → 73 (내려가는 구간에서도 0.5는 올림)
        assertThat(ScoreCalculator.priceScore(2.5)).isEqualTo(73);
    }

    @Test
    void walkMinutes() {
        // 1.5km → 24.375 → 24분, 0m → 0분, 400m → 6.5 → 7분
        assertThat(ScoreCalculator.walkMinutes(1500)).isEqualTo(24);
        assertThat(ScoreCalculator.walkMinutes(0)).isZero();
        assertThat(ScoreCalculator.walkMinutes(400)).isEqualTo(7);
    }

    @Test
    void amenityScoreByRank() {
        assertThat(ScoreCalculator.amenityScore(List.of(96, 83, 52))).isEqualTo(83);
        assertThat(ScoreCalculator.amenityScore(List.of(96, 83))).isEqualTo(91);
        assertThat(ScoreCalculator.amenityScore(List.of(52))).isEqualTo(52);
        assertThatThrownBy(() -> ScoreCalculator.amenityScore(List.of()))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> ScoreCalculator.amenityScore(List.of(1, 2, 3, 4)))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void totalCommonExample() {
        TotalScore total = ScoreCalculator.total(56, 79, 83, 40, 35, 25).orElseThrow();

        assertThat(total.totalScore()).isEqualByComparingTo("70.8");
        assertThat(total.totalScore().scale()).isEqualTo(2);
        assertThat(total.displayScore()).isEqualTo(71);
        assertThat(total.verdict()).isEqualTo(Verdict.MAYBE);
    }

    @Test
    void totalWithoutPriceReweightsRemaining() {
        TotalScore total = ScoreCalculator.total(null, 79, 83, 40, 35, 25).orElseThrow();

        assertThat(total.totalScore()).isEqualTo(new BigDecimal("80.67"));
        assertThat(total.displayScore()).isEqualTo(81);
        assertThat(total.verdict()).isEqualTo(Verdict.GOOD);
    }

    @Test
    void totalRoundsToCentsThenDisplay() {
        // API 명세 경계값: (80 × 100 + 79 × 99 + 78 × 1) ÷ 200 = 79.495 → 79.50 → 80점 살각
        TotalScore total = ScoreCalculator.total(80, 79, 78, 100, 99, 1).orElseThrow();
        assertThat(total.totalScore()).isEqualTo(new BigDecimal("79.50"));
        assertThat(total.displayScore()).isEqualTo(80);
        assertThat(total.verdict()).isEqualTo(Verdict.GOOD);
    }

    @Test
    void totalEmptyWhenNothingToJudge() {
        assertThat(ScoreCalculator.total(null, null, null, 40, 35, 25)).isEmpty();
        assertThat(ScoreCalculator.total(56, null, null, 0, 35, 65)).isEmpty();
    }

    @Test
    void totalRejectsOutOfRange() {
        assertThatThrownBy(() -> ScoreCalculator.total(101, 79, 83, 40, 35, 25))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> ScoreCalculator.total(56, 79, 83, -5, 35, 25))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void verdictCutoffs() {
        assertThat(ScoreCalculator.verdict(80)).isEqualTo(Verdict.GOOD);
        assertThat(ScoreCalculator.verdict(79)).isEqualTo(Verdict.MAYBE);
        assertThat(ScoreCalculator.verdict(60)).isEqualTo(Verdict.MAYBE);
        assertThat(ScoreCalculator.verdict(59)).isEqualTo(Verdict.PASS);
    }
}
