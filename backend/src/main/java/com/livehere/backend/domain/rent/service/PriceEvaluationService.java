package com.livehere.backend.domain.rent.service;

import com.livehere.backend.domain.rent.batch.NaviDb.LatLng;
import com.livehere.backend.domain.score.ScoreCalculator;
import com.livehere.backend.global.common.SeoulDateTimeConverter;
import com.livehere.backend.global.exception.BusinessException;
import com.livehere.backend.global.exception.ErrorCode;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 가격 항목 평가 (공개 URL 없음, 평가 API가 호출). 건물관리번호가 내비DB에 있으면 그 건물중심점,
 * 없으면 요청 좌표로 반경 시세를 비교해 가격 점수를 낸다. 좌표와 결과는 저장하지 않는다.
 */
@Service
@Transactional(readOnly = true)
public class PriceEvaluationService {

    private static final BigDecimal AREA_MIN = BigDecimal.TEN;
    private static final BigDecimal AREA_MAX = new BigDecimal("85");

    private final BuildingCenterService buildingCenterService;
    private final RentComparisonService rentComparisonService;

    public PriceEvaluationService(BuildingCenterService buildingCenterService,
            RentComparisonService rentComparisonService) {
        this.buildingCenterService = buildingCenterService;
        this.rentComparisonService = rentComparisonService;
    }

    public PriceEvaluation evaluate(PriceEvaluationRequest request) {
        return evaluate(request, LocalDate.now(SeoulDateTimeConverter.SEOUL_ZONE));
    }

    PriceEvaluation evaluate(PriceEvaluationRequest r, LocalDate today) {
        validate(r);
        LatLng center = buildingCenterService.findCenterByBuildingId(r.bdMgtSn())
                .orElseGet(() -> new LatLng(r.lat(), r.lng()));
        RentComparison c = rentComparisonService.compare(center.lat(), center.lng(), r.buildingType(),
                r.exclusiveArea(), r.areaBand(), today);
        double input = r.monthlyRent()
                + r.deposit() * RentComparisonService.conversionRate(r.buildingType()) / 100 / 12;
        // 중앙값 0(전부 보증금 0, 월세 0)은 실거래에 없지만 나눗셈을 막으려고 자료 부족으로 본다
        Double median = c.enough() && c.medianConvertedRent() > 0 ? c.medianConvertedRent() : null;
        BigDecimal diffRate = median == null ? null
                : BigDecimal.valueOf((input - median) / median * 100).setScale(1, RoundingMode.HALF_UP);
        return new PriceEvaluation(diffRate == null ? null : ScoreCalculator.priceScore(diffRate.doubleValue()),
                median, input, diffRate, c.dealCount(), c.radiusMeters(), c.areaMin(), c.areaMax(), c.deals());
    }

    private static void validate(PriceEvaluationRequest r) {
        boolean areaOk = r.exclusiveArea() != null
                ? r.areaBand() == null && r.exclusiveArea().compareTo(AREA_MIN) >= 0
                        && r.exclusiveArea().compareTo(AREA_MAX) <= 0
                : r.areaBand() != null;
        if (r.buildingType() == null || !areaOk || r.deposit() < 0 || r.monthlyRent() < 0
                || !Double.isFinite(r.lat()) || !Double.isFinite(r.lng())
                || Math.abs(r.lat()) > 90 || Math.abs(r.lng()) > 180) {
            throw new BusinessException(ErrorCode.INVALID_INPUT);
        }
    }
}
