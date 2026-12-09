package com.livehere.backend.domain.neighborhood.service;

import com.livehere.backend.domain.address.client.KakaoGeoClient;
import com.livehere.backend.domain.amenity.dto.AmenityResponse;
import com.livehere.backend.domain.amenity.service.AmenityService;
import com.livehere.backend.domain.commute.service.Commute;
import com.livehere.backend.domain.commute.service.CommuteService;
import com.livehere.backend.domain.criteria.dto.CriteriaResponse;
import com.livehere.backend.domain.criteria.dto.CriteriaResponse.Weights;
import com.livehere.backend.domain.criteria.service.UserCriteriaService;
import com.livehere.backend.domain.evaluation.dto.TotalEvaluationRequest;
import com.livehere.backend.domain.neighborhood.dto.NeighborhoodRecommendationResponse;
import com.livehere.backend.domain.neighborhood.dto.NeighborhoodRecommendationResponse.Candidate;
import com.livehere.backend.domain.neighborhood.dto.NeighborhoodRecommendationResponse.CommuteSource;
import com.livehere.backend.domain.neighborhood.dto.NeighborhoodRecommendationResponse.Current;
import com.livehere.backend.domain.neighborhood.service.CommuteEstimator.Point;
import com.livehere.backend.domain.neighborhood.station.Geo;
import com.livehere.backend.domain.rent.batch.NaviDb.LatLng;
import com.livehere.backend.domain.rent.service.BuildingCenterService;
import com.livehere.backend.domain.rent.service.DongRent;
import com.livehere.backend.domain.rent.service.DongRentService;
import com.livehere.backend.domain.rent.service.PriceEvaluation;
import com.livehere.backend.domain.rent.service.PriceEvaluationRequest;
import com.livehere.backend.domain.rent.service.PriceEvaluationService;
import com.livehere.backend.domain.rent.service.RentComparisonService;
import com.livehere.backend.domain.score.ScoreCalculator;
import com.livehere.backend.global.common.Parallel;
import com.livehere.backend.global.common.SeoulDateTimeConverter;
import com.livehere.backend.global.common.enums.AmenityType;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.concurrent.CompletableFuture;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;

/**
 * 더 나은 동네 (C3). 지금 집 반경 3km 안의 법정동을 같은 기준으로 채점해, 지금보다 10점 이상 높은 곳을 추천한다.
 * 가격 = 그 동 보통 가격(중앙값)을 지금 내는 금액과 비교, 출퇴근 = 지하철 공식 추정으로 후보를 고른 뒤 높은 순 몇 곳만
 * 카카오 대중교통으로 다시 잼(C4 상세와 같은 값), 생활 = 동 이름 좌표로 카카오 실시간 조회.
 * 결과와 카카오 응답은 저장하지 않는다. 동 대표점(내비DB 평균)은 카카오로 보내지 않고 거리 계산에만 쓴다.
 * 화면의 지금 점수는 결과 화면(B3) 점수를 받아 그대로 쓴다. 후보는 그 점수와, 같은 공식으로 낸 지금 집 예상 점수
 * 둘 다보다 10점 이상 높아야 한다. 출퇴근 계산 방식 차이(카카오 경로 대 역간 추정)만으로 추천되지 않게 하려는 것이다.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class NeighborhoodRecommendationService {

    static final int RADIUS_METERS = 3000;
    static final int MIN_SCORE_GAIN = 10;
    static final int MAX_RESULTS = 2;
    // 생활을 100점으로 쳐도 +10점을 못 넘는 동은 카카오를 부르지 않고, 남은 동도 이 수까지만 조회한다
    static final int MAX_AMENITY_LOOKUPS = 15;
    private static final int AMENITY_BEST = 100;
    // 지하철 추정으로 +10을 넘은 동 중 높은 순 이 수만큼 카카오 대중교통으로 다시 잰다 (하루 한도 1000건)
    static final int MAX_ROUTE_CHECKS = 4;
    private static final Commute NO_ROUTE = new Commute(null, null, null, null);

    private final UserCriteriaService criteriaService;
    private final PriceEvaluationService priceService;
    private final BuildingCenterService buildingCenterService;
    private final DongRentService dongRentService;
    private final CommuteEstimator commuteEstimator;
    private final AmenityService amenityService;
    private final KakaoGeoClient kakaoGeoClient;
    private final CommuteService commuteService;

    /** weights: 결과 화면에서 이 결과에만 바꾼 중요도. 없으면 나의 기준 중요도 */
    public NeighborhoodRecommendationResponse recommend(Long userId, TotalEvaluationRequest request,
            Integer resultScore, Weights weights) {
        CriteriaResponse criteria = criteriaService.get(userId);
        if (weights != null) {
            criteria = new CriteriaResponse(criteria.workplace(), criteria.buildingType(), criteria.amenities(),
                    criteria.preset(), weights);
        }
        return recommend(criteria, request, resultScore, LocalDate.now(SeoulDateTimeConverter.SEOUL_ZONE));
    }

    NeighborhoodRecommendationResponse recommend(CriteriaResponse criteria, TotalEvaluationRequest request,
            LocalDate today) {
        return recommend(criteria, request, null, today);
    }

    /** resultScore: 결과 화면(B3) 총점. 없으면 같은 공식으로 낸 지금 집 예상 점수를 보여 준다 */
    NeighborhoodRecommendationResponse recommend(CriteriaResponse criteria, TotalEvaluationRequest request,
            Integer resultScore, LocalDate today) {
        List<AmenityType> amenities = criteria.amenities();
        Weights weights = criteria.weights();
        // 입력 확인도 여기서 한다. 잘못된 입력이면 카카오를 부르기 전에 400
        PriceEvaluation currentPrice = priceService.evaluate(new PriceEvaluationRequest(request.lat(), request.lng(),
                request.bdMgtSn(), request.buildingType(), request.exclusiveArea(),
                request.deposit(), request.monthlyRent()));
        // 지금 집 생활 점수는 결과 화면과 같은 좌표(카카오/핀)로 조회한다. 그동안 DB 계산을 한다
        CompletableFuture<AmenityResponse> currentAmenityFuture = Parallel.start(
                () -> amenityService.evaluate(request.lat(), request.lng(), amenities));

        Optional<LatLng> buildingCenter = buildingCenterService.findCenterByBuildingId(request.bdMgtSn());
        LatLng home = buildingCenter.orElseGet(() -> new LatLng(request.lat(), request.lng()));
        List<DongRent> dongs = dongRentService.nearbyDongs(home.lat(), home.lng(), RADIUS_METERS,
                request.buildingType(), request.exclusiveArea(), today);
        String homeBjd = request.bdMgtSn() != null ? request.bdMgtSn().substring(0, 10)
                : pinDongCode(request.lat(), request.lng(), dongs);
        List<DongRent> candidates = dongs.stream().filter(d -> !d.bjdCode().equals(homeBjd)).toList();

        // 출퇴근 추정 출발점: 건물중심점 → 핀(사용자가 직접 찍은 좌표) → 지금 동 대표점. 카카오 주소 좌표는 쓰지 않는다
        Optional<Point> currentOrigin = buildingCenter.map(c -> new Point(c.lat(), c.lng()))
                .or(() -> request.bdMgtSn() == null ? Optional.of(new Point(request.lat(), request.lng()))
                        : dongs.stream().filter(d -> d.bjdCode().equals(homeBjd)).findFirst()
                                .map(d -> new Point(d.centerLat(), d.centerLng())));
        Optional<LatLng> workplace = buildingCenterService.findCenterByBuildingId(criteria.workplace().bdMgtSn());
        List<Point> origins = new ArrayList<>();
        currentOrigin.ifPresent(origins::add);
        candidates.forEach(d -> origins.add(new Point(d.centerLat(), d.centerLng())));
        List<OptionalInt> minutes = workplace.isEmpty() ? List.of()
                : commuteEstimator.estimate(origins, new Point(workplace.get().lat(), workplace.get().lng()));
        int offset = currentOrigin.isPresent() ? 1 : 0;
        Integer currentCommute = currentOrigin.isPresent() && !minutes.isEmpty() ? boxed(minutes.getFirst()) : null;

        AmenityResponse currentAmenity = Parallel.join(currentAmenityFuture);
        Integer currentEstimate = displayScore(currentPrice.priceScore(), commuteScore(currentCommute),
                currentAmenity.amenityScore(), weights);
        Integer currentTotal = resultScore != null ? resultScore : currentEstimate;
        int shown = currentTotal == null ? 0 : currentTotal;
        int baseline = Math.max(shown, currentEstimate == null ? 0 : currentEstimate);
        Current current = new Current(currentTotal, currentPrice.priceScore(), currentCommute,
                commuteScore(currentCommute), currentAmenity.amenityScore());

        List<Partial> partials = new ArrayList<>();
        for (int i = 0; i < candidates.size(); i++) {
            DongRent dong = candidates.get(i);
            Integer commute = minutes.isEmpty() ? null : boxed(minutes.get(offset + i));
            BigDecimal diffRate = priceDiffRate(dong.medianConvertedRent(), currentPrice.inputConvertedRent());
            Integer priceScore = diffRate == null ? null : ScoreCalculator.priceScore(diffRate.doubleValue());
            Integer best = displayScore(priceScore, commuteScore(commute), amenities.isEmpty() ? null : AMENITY_BEST,
                    weights);
            if (best != null && best >= baseline + MIN_SCORE_GAIN) {
                partials.add(new Partial(dong, diffRate, priceScore, commute, best,
                        Geo.meters(home.lat(), home.lng(), dong.centerLat(), dong.centerLng())));
            }
        }
        List<Partial> lookups = partials.stream()
                .sorted(Comparator.comparingInt(Partial::bestCase).reversed().thenComparingDouble(Partial::meters))
                .limit(MAX_AMENITY_LOOKUPS).toList();
        List<CompletableFuture<Spot>> spots = lookups.stream()
                .map(p -> Parallel.start(() -> spot(p.dong(), amenities))).toList();

        List<Scored> scored = new ArrayList<>();
        for (int i = 0; i < lookups.size(); i++) {
            Partial p = lookups.get(i);
            Spot spot = Parallel.join(spots.get(i));
            Integer total = displayScore(p.priceScore(), commuteScore(p.commuteMinutes()), spot.amenityScore(),
                    weights);
            if (total != null && total >= baseline + MIN_SCORE_GAIN) {
                scored.add(new Scored(p, spot, total));
            }
        }
        scored.sort(Comparator.comparingInt(Scored::total).reversed()
                .thenComparingDouble(s -> s.partial().meters()));

        // 지하철 추정은 후보를 고르는 데만 쓰고, 높은 순 몇 곳은 C4 상세와 같은 카카오 대중교통 경로로 다시 잰다.
        // 출발점도 C4와 같은 동 이름 카카오 좌표라 목록 점수와 상세 점수가 같아진다. 경로는 이 요청 안에서만 쓴다
        List<Scored> checks = scored.subList(0, Math.min(MAX_ROUTE_CHECKS, scored.size()));
        boolean routeMatters = weights.commute() != null && weights.commute() > 0;
        List<CompletableFuture<Commute>> routes = checks.stream()
                .map(s -> routeMatters && s.spot().point().isPresent()
                        ? Parallel.start(() -> route(s.spot().point().get(), criteria.workplace()))
                        : CompletableFuture.completedFuture(NO_ROUTE))
                .toList();

        List<Candidate> result = new ArrayList<>();
        for (int i = 0; i < checks.size(); i++) {
            Scored s = checks.get(i);
            Partial p = s.partial();
            Commute route = Parallel.join(routes.get(i));
            boolean byRoute = route.totalMinutes() != null;
            Integer commuteMinutes = byRoute ? route.totalMinutes() : p.commuteMinutes();
            Integer total = byRoute
                    ? displayScore(p.priceScore(), route.commuteScore(), s.spot().amenityScore(), weights)
                    : Integer.valueOf(s.total());
            // 실제 경로로 재 보니 +10을 못 넘으면 뺀다. 다음 후보가 그 자리를 채운다
            if (total != null && total >= baseline + MIN_SCORE_GAIN) {
                result.add(new Candidate(p.dong().bjdCode(), p.dong().sggName(), p.dong().dongName(),
                        roundTo100(p.meters()), p.dong().dealCount(), round1(p.dong().medianConvertedRent()),
                        p.diffRate(), p.priceScore(), commuteMinutes, commuteScore(commuteMinutes),
                        byRoute ? CommuteSource.TRANSIT : CommuteSource.SUBWAY_ESTIMATE,
                        byRoute ? route.transferCount() : null,
                        s.spot().amenityScore(), total, total - shown));
            }
        }
        result.sort(Comparator.comparingInt(Candidate::estimatedScore).reversed()
                .thenComparingInt(Candidate::distanceMeters));
        return new NeighborhoodRecommendationResponse(current, candidates.size(),
                List.copyOf(result.subList(0, Math.min(MAX_RESULTS, result.size()))), weights);
    }

    // 동 대표점이 아니라 "서울특별시 구 동" 주소의 카카오 좌표(동 중심 근처)로 시설과 경로를 본다. C4(FE)도 같은 주소를 쓴다.
    // 좌표와 결과는 이 요청 안에서만 쓴다
    private Spot spot(DongRent dong, List<AmenityType> amenities) {
        if (dong.sggName() == null) {
            return new Spot(Optional.empty(), null);
        }
        Optional<KakaoGeoClient.LatLng> point;
        try {
            point = kakaoGeoClient.addressToCoord("서울특별시 " + dong.sggName() + " " + dong.dongName());
        } catch (HttpClientErrorException e) {
            if (e.getStatusCode().isSameCodeAs(HttpStatus.TOO_MANY_REQUESTS)) {
                return new Spot(Optional.empty(), null);
            }
            throw e;
        }
        Integer amenityScore = amenities.isEmpty() ? null
                : point.map(p -> amenityService.evaluate(p.lat(), p.lng(), amenities).amenityScore()).orElse(null);
        return new Spot(point, amenityScore);
    }

    // 결과 화면, C4와 같은 카카오 대중교통 경로. 한도, 타임아웃, 경로 없음, 그 밖의 오류면 지하철 추정을 그대로 쓴다
    private Commute route(KakaoGeoClient.LatLng from, CriteriaResponse.Workplace workplace) {
        try {
            return commuteService.evaluate(from.lat(), from.lng(), workplace.address());
        } catch (RuntimeException e) {
            log.warn("동네 추천 출퇴근 경로 조회 실패, 지하철 추정 사용: {}", e.getClass().getSimpleName());
            return NO_ROUTE;
        }
    }

    /** 그 동 보통 가격이 지금 내는 금액보다 비싼 정도(%). 지금 0원이면 비교할 수 없어 null */
    // 핀으로 고른 집은 건물관리번호가 없어, 핀이 놓인 필지의 구·동 이름으로 주변 동 중 지금 동을 찾는다.
    // 카카오가 실패하면 지금 동을 모른 채 지금 동이 추천될 수 있어 예외를 그대로 올려 추천을 멈춘다 (화면은 다시 시도).
    // 강 위처럼 필지가 없거나 지금 동에 비교할 거래가 없으면 뺄 동이 없다 (좌표 변환 결과는 저장하지 않음)
    private String pinDongCode(double lat, double lng, List<DongRent> dongs) {
        return kakaoGeoClient.coordToAddress(lat, lng)
                .flatMap(a -> dongs.stream().filter(d -> d.sggName().equals(a.parcel().sggName())
                        && d.dongName().equals(a.parcel().dongName())).findFirst())
                .map(DongRent::bjdCode).orElse(null);
    }

    static BigDecimal priceDiffRate(double dongMedian, double inputConverted) {
        if (inputConverted <= 0 || dongMedian <= 0) {
            return null;
        }
        return BigDecimal.valueOf((dongMedian - inputConverted) / inputConverted * 100).setScale(1, RoundingMode.HALF_UP);
    }

    private static Integer displayScore(Integer price, Integer commute, Integer amenity, Weights w) {
        return ScoreCalculator.total(price, commute, amenity, w.price(), w.commute(), w.amenity())
                .map(ScoreCalculator.TotalScore::displayScore).orElse(null);
    }

    private static Integer commuteScore(Integer minutes) {
        return minutes == null ? null : ScoreCalculator.commuteScore(minutes);
    }

    private static Integer boxed(OptionalInt value) {
        return value.isPresent() ? value.getAsInt() : null;
    }

    private static int roundTo100(double meters) {
        return (int) Math.round(meters / 100) * 100;
    }

    private static double round1(double value) {
        return BigDecimal.valueOf(value).setScale(1, RoundingMode.HALF_UP).doubleValue();
    }

    private record Spot(Optional<KakaoGeoClient.LatLng> point, Integer amenityScore) {
    }

    private record Scored(Partial partial, Spot spot, int total) {
    }

    private record Partial(DongRent dong, BigDecimal diffRate, Integer priceScore, Integer commuteMinutes,
            int bestCase, double meters) {
    }
}
