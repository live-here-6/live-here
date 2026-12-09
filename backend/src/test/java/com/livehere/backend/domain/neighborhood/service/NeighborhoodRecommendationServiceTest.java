package com.livehere.backend.domain.neighborhood.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.livehere.backend.domain.address.client.KakaoGeoClient;
import com.livehere.backend.domain.amenity.dto.AmenityResponse;
import com.livehere.backend.domain.amenity.service.AmenityService;
import com.livehere.backend.domain.commute.service.Commute;
import com.livehere.backend.domain.commute.service.CommuteService;
import com.livehere.backend.domain.criteria.dto.CriteriaResponse;
import com.livehere.backend.domain.criteria.dto.CriteriaResponse.Weights;
import com.livehere.backend.domain.criteria.dto.CriteriaResponse.Workplace;
import com.livehere.backend.domain.criteria.service.UserCriteriaService;
import com.livehere.backend.domain.evaluation.dto.TotalEvaluationRequest;
import com.livehere.backend.domain.neighborhood.dto.NeighborhoodRecommendationResponse.CommuteSource;
import com.livehere.backend.domain.neighborhood.service.CommuteEstimator.Point;
import com.livehere.backend.domain.score.ScoreCalculator;
import com.livehere.backend.domain.rent.batch.NaviDb.LatLng;
import com.livehere.backend.domain.rent.service.BuildingCenterService;
import com.livehere.backend.domain.rent.service.DongRent;
import com.livehere.backend.domain.rent.service.DongRentService;
import com.livehere.backend.domain.rent.service.PriceEvaluation;
import com.livehere.backend.domain.rent.service.PriceEvaluationService;
import com.livehere.backend.global.common.enums.AmenityType;
import com.livehere.backend.global.common.enums.BuildingType;
import com.livehere.backend.global.common.enums.Preset;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.OptionalInt;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

// 좌표와 동은 지어낸 값. 비중 40/35/25 (균형형)
class NeighborhoodRecommendationServiceTest {

    private static final String HOME_BD = "1162010100" + "0".repeat(15);
    private static final String WORK_BD = "1168010100" + "1".repeat(15);
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 5);
    private static final CriteriaResponse CRITERIA = new CriteriaResponse(new Workplace("회사", null, WORK_BD),
            BuildingType.VILLA, List.of(AmenityType.MART), Preset.BALANCED,
            new Weights((short) 40, (short) 35, (short) 25));
    // 보증금 0, 월세 60 → 월세로 치면 60
    private static final TotalEvaluationRequest REQUEST = new TotalEvaluationRequest(37.48, 126.95, HOME_BD,
            BuildingType.VILLA, 0, 60, new BigDecimal("24"));

    private final PriceEvaluationService price = mock(PriceEvaluationService.class);
    private final BuildingCenterService centers = mock(BuildingCenterService.class);
    private final DongRentService dongRent = mock(DongRentService.class);
    private final CommuteEstimator estimator = mock(CommuteEstimator.class);
    private final AmenityService amenity = mock(AmenityService.class);
    private final KakaoGeoClient geo = mock(KakaoGeoClient.class);
    private final CommuteService commute = mock(CommuteService.class);
    private final NeighborhoodRecommendationService service = new NeighborhoodRecommendationService(
            mock(UserCriteriaService.class), price, centers, dongRent, estimator, amenity, geo, commute);

    @BeforeEach
    void setUp() {
        // 지금 집: 가격 50점(보통보다 10% 비쌈), 생활 40점
        when(price.evaluate(any())).thenReturn(new PriceEvaluation(50, 54.5, 60.0, new BigDecimal("10.0"),
                10, 500, BigDecimal.TEN, BigDecimal.TEN, List.of()));
        when(centers.findCenterByBuildingId(HOME_BD)).thenReturn(Optional.of(new LatLng(37.4800, 126.9500)));
        when(centers.findCenterByBuildingId(WORK_BD)).thenReturn(Optional.of(new LatLng(37.5000, 127.0300)));
        when(amenity.evaluate(eq(37.48), eq(126.95), anyList())).thenReturn(score(40));
        // 기본은 카카오 경로가 없어 지하철 추정을 그대로 쓴다
        when(commute.evaluate(anyDouble(), anyDouble(), anyString())).thenReturn(new Commute(null, null, null, null));
    }

    @Test
    void recommendsUpToTwoDongsAtLeastTenPointsBetterUsingSameCriteria() {
        when(dongRent.nearbyDongs(anyDouble(), anyDouble(), anyInt(), any(), any(), any())).thenReturn(List.of(
                dong("1162010100", "봉천동", 60.0, 37.4810),  // 지금 집의 동 → 제외
                dong("1162010200", "신림동", 54.0, 37.4900),  // 10% 저렴 → 가격 100
                dong("1162010300", "남현동", 57.0, 37.4700),  // 5% 저렴 → 가격 90
                dong("1162010400", "서원동", 54.0, 37.4950),  // 가격 100이지만 출퇴근이 멀다
                dong("1162010500", "대학동", 66.0, 37.4600))); // 10% 비쌈 → 가격 50, 출퇴근 40점이라 생활 100이어도 59점
        // 출발점 순서: 지금 집, 신림, 남현, 서원, 대학
        when(estimator.estimate(anyList(), any())).thenReturn(List.of(
                OptionalInt.of(45), OptionalInt.of(40), OptionalInt.of(40), OptionalInt.of(90), OptionalInt.of(60)));
        when(geo.addressToCoord(anyString())).thenReturn(Optional.of(new KakaoGeoClient.LatLng(37.49, 126.93)));
        when(amenity.evaluate(eq(37.49), eq(126.93), anyList())).thenReturn(score(70));

        var result = service.recommend(CRITERIA, REQUEST, TODAY);

        // 지금: (50×40 + 70×35 + 40×25) / 100 = 54.5 → 55
        assertThat(result.current().estimatedScore()).isEqualTo(55);
        assertThat(result.current().commuteMinutes()).isEqualTo(45);
        assertThat(result.comparedCount()).isEqualTo(4);
        // 신림: (100×40 + 77×35 + 70×25) / 100 = 84.45 → 84 / 남현: (90×40 + 77×35 + 70×25) / 100 = 80.45 → 80
        // 서원: (100×40 + 0×35 + 70×25) / 100 = 57.5 → 58 → +10 못 넘어 제외
        assertThat(result.candidates()).extracting(c -> c.dongName()).containsExactly("신림동", "남현동");
        assertThat(result.candidates().getFirst()).satisfies(c -> {
            assertThat(c.sggName()).isEqualTo("관악구");
            assertThat(c.priceDiffRate()).isEqualByComparingTo("-10.0");
            assertThat(c.priceScore()).isEqualTo(100);
            assertThat(c.commuteScore()).isEqualTo(77);
            assertThat(c.amenityScore()).isEqualTo(70);
            assertThat(c.estimatedScore()).isEqualTo(84);
            assertThat(c.scoreGain()).isEqualTo(29);
            assertThat(c.distanceMeters()).isEqualTo(1100);
        });
        // 대학동은 생활 100점이어도 안 되므로 카카오를 부르지 않는다 (동 이름 주소 검색만 확인)
        verify(geo, never()).addressToCoord("서울특별시 관악구 대학동");
        verify(geo).addressToCoord("서울특별시 관악구 신림동");
    }

    @Test
    void showsResultScreenScoreAndNeedsTenPointsOverBothScores() {
        when(dongRent.nearbyDongs(anyDouble(), anyDouble(), anyInt(), any(), any(), any())).thenReturn(List.of(
                dong("1162010200", "신림동", 54.0, 37.4900),   // 84점 (위 테스트와 같음)
                dong("1162010300", "남현동", 63.0, 37.4700)));  // 5% 비쌈 → 가격 70, (70×40 + 77×35 + 70×25)/100 = 72.45 → 72
        when(estimator.estimate(anyList(), any())).thenReturn(List.of(
                OptionalInt.of(45), OptionalInt.of(40), OptionalInt.of(40)));
        when(geo.addressToCoord(anyString())).thenReturn(Optional.of(new KakaoGeoClient.LatLng(37.49, 126.93)));
        when(amenity.evaluate(eq(37.49), eq(126.93), anyList())).thenReturn(score(70));

        // 결과 화면(카카오 경로)은 36점, 같은 공식 예상은 55점 (위 테스트와 같음)
        var lower = service.recommend(CRITERIA, REQUEST, 36, TODAY);
        assertThat(lower.current().estimatedScore()).isEqualTo(36);
        // 남현 72는 36 + 10, 같은 공식 55 + 10 둘 다 넘어 추천. 차이는 화면 점수(36) 기준
        assertThat(lower.candidates()).extracting(c -> c.dongName()).containsExactly("신림동", "남현동");
        assertThat(lower.candidates().getFirst().scoreGain()).isEqualTo(84 - 36);

        // 결과 화면이 더 높으면(68점) 68 + 10 = 78을 넘어야 한다 → 남현 72 제외
        var higher = service.recommend(CRITERIA, REQUEST, 68, TODAY);
        assertThat(higher.current().estimatedScore()).isEqualTo(68);
        assertThat(higher.candidates()).singleElement().satisfies(c -> assertThat(c.scoreGain()).isEqualTo(16));
    }

    @Test
    void estimateAloneDoesNotRecommendWhenResultScoreIsMuchLower() {
        // 결과 화면 40점이어도 같은 공식 예상 55점 + 10을 못 넘는 동(60점)은 계산 방식 차이일 뿐이라 빼낸다
        when(dongRent.nearbyDongs(anyDouble(), anyDouble(), anyInt(), any(), any(), any()))
                .thenReturn(List.of(dong("1162010300", "남현동", 66.0, 37.4700))); // 가격 50, (50×40+77×35+70×25)/100 = 64.45 → 64
        when(estimator.estimate(anyList(), any())).thenReturn(List.of(OptionalInt.of(45), OptionalInt.of(40)));
        when(geo.addressToCoord(anyString())).thenReturn(Optional.of(new KakaoGeoClient.LatLng(37.49, 126.93)));
        when(amenity.evaluate(eq(37.49), eq(126.93), anyList())).thenReturn(score(70));

        var result = service.recommend(CRITERIA, REQUEST, 40, TODAY);

        assertThat(result.current().estimatedScore()).isEqualTo(40);
        assertThat(result.candidates()).isEmpty();
    }

    @Test
    void neverSendsDongCenterToKakao() {
        when(dongRent.nearbyDongs(anyDouble(), anyDouble(), anyInt(), any(), any(), any()))
                .thenReturn(List.of(dong("1162010200", "신림동", 54.0, 37.4911)));
        when(estimator.estimate(anyList(), any())).thenReturn(List.of(OptionalInt.of(45), OptionalInt.of(30)));
        when(geo.addressToCoord(anyString())).thenReturn(Optional.of(new KakaoGeoClient.LatLng(37.49, 126.93)));
        when(amenity.evaluate(eq(37.49), eq(126.93), anyList())).thenReturn(score(70));

        service.recommend(CRITERIA, REQUEST, TODAY);

        ArgumentCaptor<Double> lat = ArgumentCaptor.forClass(Double.class);
        verify(amenity, org.mockito.Mockito.atLeastOnce()).evaluate(lat.capture(), anyDouble(), anyList());
        assertThat(lat.getAllValues()).doesNotContain(37.4911);
        // 출퇴근 추정 출발점은 건물중심점과 동 대표점 (서버 안에서만)
        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<Point>> origins = ArgumentCaptor.forClass(List.class);
        verify(estimator).estimate(origins.capture(), eq(new Point(37.5, 127.03)));
        assertThat(origins.getValue()).containsExactly(new Point(37.48, 126.95), new Point(37.4911, 126.95));
    }

    @Test
    void pinnedHomeExcludesDongUnderThePin() {
        // 핀으로 고른 집: 건물관리번호가 없어 핀 필지의 구·동 이름으로 지금 동을 찾는다
        TotalEvaluationRequest pinned = new TotalEvaluationRequest(37.48, 126.95, null,
                BuildingType.VILLA, 0, 60, new BigDecimal("24"));
        when(geo.coordToAddress(37.48, 126.95)).thenReturn(Optional.of(new KakaoGeoClient.Addresses(
                "서울 관악구 봉천동 1", null, new KakaoGeoClient.Parcel("관악구", "봉천동", false, 1, 0))));
        when(dongRent.nearbyDongs(anyDouble(), anyDouble(), anyInt(), any(), any(), any())).thenReturn(List.of(
                dong("1162010100", "봉천동", 54.0, 37.4810),
                dong("1162010200", "신림동", 54.0, 37.4900)));
        when(estimator.estimate(anyList(), any())).thenReturn(List.of(OptionalInt.of(45), OptionalInt.of(40)));
        when(geo.addressToCoord(anyString())).thenReturn(Optional.of(new KakaoGeoClient.LatLng(37.49, 126.93)));
        when(amenity.evaluate(eq(37.49), eq(126.93), anyList())).thenReturn(score(70));

        var result = service.recommend(CRITERIA, pinned, TODAY);

        assertThat(result.comparedCount()).isEqualTo(1);
        assertThat(result.candidates()).extracting(c -> c.dongName()).containsExactly("신림동");
        // 출퇴근 출발점은 동 대표점이 아니라 핀
        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<Point>> origins = ArgumentCaptor.forClass(List.class);
        verify(estimator).estimate(origins.capture(), any());
        assertThat(origins.getValue().getFirst()).isEqualTo(new Point(37.48, 126.95));
    }

    @Test
    void pinnedHomeStopsWhenDongUnderThePinIsUnknown() {
        // 카카오가 실패하면 지금 동을 모른다. 지금 동이 "더 나은 동네"로 나오지 않게 추천을 멈춘다
        TotalEvaluationRequest pinned = new TotalEvaluationRequest(37.48, 126.95, null,
                BuildingType.VILLA, 0, 60, new BigDecimal("24"));
        when(geo.coordToAddress(37.48, 126.95)).thenThrow(new IllegalStateException("카카오 좌표 변환 실패"));
        when(dongRent.nearbyDongs(anyDouble(), anyDouble(), anyInt(), any(), any(), any()))
                .thenReturn(List.of(dong("1162010100", "봉천동", 54.0, 37.4810)));

        assertThatThrownBy(() -> service.recommend(CRITERIA, pinned, TODAY))
                .isInstanceOf(IllegalStateException.class);
        verify(estimator, never()).estimate(anyList(), any());
    }

    @Test
    void noWorkplaceCenterMeansCommuteLeftOut() {
        when(centers.findCenterByBuildingId(WORK_BD)).thenReturn(Optional.empty());
        when(dongRent.nearbyDongs(anyDouble(), anyDouble(), anyInt(), any(), any(), any()))
                .thenReturn(List.of(dong("1162010200", "신림동", 48.0, 37.4900)));
        when(geo.addressToCoord(anyString())).thenReturn(Optional.of(new KakaoGeoClient.LatLng(37.49, 126.93)));
        when(amenity.evaluate(eq(37.49), eq(126.93), anyList())).thenReturn(score(70));

        var result = service.recommend(CRITERIA, REQUEST, TODAY);

        verify(estimator, never()).estimate(anyList(), any());
        assertThat(result.current().commuteMinutes()).isNull();
        // 지금: (50×40 + 40×25) / 65 = 46.2 → 46 / 신림: (100×40 + 70×25) / 65 = 88.5 → 88
        assertThat(result.current().estimatedScore()).isEqualTo(46);
        assertThat(result.candidates()).singleElement().satisfies(c -> {
            assertThat(c.commuteMinutes()).isNull();
            assertThat(c.estimatedScore()).isEqualTo(88);
        });
    }

    // 지하철 추정으로 고른 뒤 C4와 같은 카카오 경로로 다시 재서, 목록 점수 = 상세 점수가 되게 한다
    @Test
    void rescoresTopCandidatesWithTransitRouteLikeDetailScreen() {
        givenThreeCandidates();
        // 신림: 카카오 54분 환승 2회 → 출퇴근 52 → (100×40 + 52×35 + 70×25)/100 = 75.7 → 76 (추정 40분이면 84)
        when(commute.evaluate(eq(37.49), eq(126.93), eq("회사"))).thenReturn(route(54, 2));
        // 남현: 카카오 80분 → 출퇴근 13 → (90×40 + 13×35 + 70×25)/100 = 58 → +10 못 넘어 빠진다
        when(commute.evaluate(eq(37.47), eq(126.93), eq("회사"))).thenReturn(route(80, 1));
        // 서원: 경로 없음(한도 등) → 추정 45분 그대로 → (90×40 + 70×35 + 70×25)/100 = 78

        var result = service.recommend(CRITERIA, REQUEST, TODAY);

        assertThat(result.candidates()).extracting(c -> c.dongName()).containsExactly("서원동", "신림동");
        assertThat(result.candidates().get(0)).satisfies(c -> {
            assertThat(c.estimatedScore()).isEqualTo(78);
            assertThat(c.commuteMinutes()).isEqualTo(45);
            assertThat(c.commuteSource()).isEqualTo(CommuteSource.SUBWAY_ESTIMATE);
            assertThat(c.transferCount()).isNull();
        });
        assertThat(result.candidates().get(1)).satisfies(c -> {
            assertThat(c.estimatedScore()).isEqualTo(76);
            assertThat(c.commuteMinutes()).isEqualTo(54);
            assertThat(c.commuteScore()).isEqualTo(52);
            assertThat(c.commuteSource()).isEqualTo(CommuteSource.TRANSIT);
            assertThat(c.transferCount()).isEqualTo(2);
            assertThat(c.scoreGain()).isEqualTo(76 - 55);
        });
    }

    @Test
    void routeErrorFallsBackToSubwayEstimate() {
        givenThreeCandidates();
        when(commute.evaluate(anyDouble(), anyDouble(), anyString())).thenThrow(new IllegalStateException("카카오 오류"));

        var result = service.recommend(CRITERIA, REQUEST, TODAY);

        // 신림 84, 남현 80 (추정 그대로)
        assertThat(result.candidates()).extracting(c -> c.estimatedScore()).containsExactly(84, 80);
        assertThat(result.candidates()).allSatisfy(
                c -> assertThat(c.commuteSource()).isEqualTo(CommuteSource.SUBWAY_ESTIMATE));
    }

    @Test
    void commuteWeightZeroSkipsRouteLookups() {
        givenThreeCandidates();
        CriteriaResponse noCommute = new CriteriaResponse(CRITERIA.workplace(), CRITERIA.buildingType(),
                CRITERIA.amenities(), CRITERIA.preset(), new Weights((short) 60, (short) 0, (short) 40));

        service.recommend(noCommute, REQUEST, TODAY);

        verify(commute, never()).evaluate(anyDouble(), anyDouble(), anyString());
    }

    private void givenThreeCandidates() {
        when(dongRent.nearbyDongs(anyDouble(), anyDouble(), anyInt(), any(), any(), any())).thenReturn(List.of(
                dong("1162010200", "신림동", 54.0, 37.4900),   // 10% 저렴 → 가격 100
                dong("1162010300", "남현동", 57.0, 37.4700),   // 5% 저렴 → 가격 90
                dong("1162010400", "서원동", 57.0, 37.4950))); // 5% 저렴 → 가격 90
        when(estimator.estimate(anyList(), any())).thenReturn(List.of(
                OptionalInt.of(45), OptionalInt.of(40), OptionalInt.of(40), OptionalInt.of(45)));
        when(geo.addressToCoord("서울특별시 관악구 신림동")).thenReturn(Optional.of(new KakaoGeoClient.LatLng(37.49, 126.93)));
        when(geo.addressToCoord("서울특별시 관악구 남현동")).thenReturn(Optional.of(new KakaoGeoClient.LatLng(37.47, 126.93)));
        when(geo.addressToCoord("서울특별시 관악구 서원동")).thenReturn(Optional.of(new KakaoGeoClient.LatLng(37.495, 126.93)));
        when(amenity.evaluate(anyDouble(), eq(126.93), anyList())).thenReturn(score(70));
    }

    private static Commute route(int minutes, int transfers) {
        return new Commute(minutes, 5, transfers, ScoreCalculator.commuteScore(minutes));
    }

    @Test
    void priceDiffRateComparesDongMedianWithWhatYouPayNow() {
        assertThat(NeighborhoodRecommendationService.priceDiffRate(54, 60)).isEqualByComparingTo("-10.0");
        assertThat(NeighborhoodRecommendationService.priceDiffRate(66, 60)).isEqualByComparingTo("10.0");
        assertThat(NeighborhoodRecommendationService.priceDiffRate(50, 0)).isNull();
    }

    private static DongRent dong(String bjd, String name, double median, double lat) {
        return new DongRent(bjd, "관악구", name, 12, median, lat, 126.95);
    }

    private static AmenityResponse score(int value) {
        return new AmenityResponse(value, null, null, null);
    }
}
