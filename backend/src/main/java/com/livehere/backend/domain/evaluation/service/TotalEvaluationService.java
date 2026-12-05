package com.livehere.backend.domain.evaluation.service;

import com.livehere.backend.domain.amenity.service.AmenityService;
import com.livehere.backend.domain.commute.service.CommuteService;
import com.livehere.backend.domain.criteria.service.UserCriteriaService;
import com.livehere.backend.domain.criteria.dto.CriteriaResponse.Weights;
import com.livehere.backend.global.common.enums.AmenityType;
import java.util.List;
import com.livehere.backend.domain.evaluation.dto.TotalEvaluationRequest;
import com.livehere.backend.domain.evaluation.dto.TotalEvaluationResponse;
import com.livehere.backend.domain.rent.service.PriceEvaluationRequest;
import com.livehere.backend.domain.rent.service.PriceEvaluationService;
import com.livehere.backend.domain.score.ScoreCalculator;
import com.livehere.backend.global.common.Parallel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class TotalEvaluationService {
    private final UserCriteriaService criteriaService;
    private final PriceEvaluationService priceService;
    private final CommuteService commuteService;
    private final AmenityService amenityService;

    public TotalEvaluationResponse evaluate(Long userId, TotalEvaluationRequest request) {
        // 기준은 읽기 트랜잭션 안에서 사본으로 읽고 외부 호출 중에는 트랜잭션을 유지하지 않는다.
        var criteria = criteriaService.get(userId);
        return evaluate(request, criteria.workplace().address(), criteria.amenities(), criteria.weights());
    }

    TotalEvaluationResponse evaluate(TotalEvaluationRequest request, String workplaceAddress,
            List<AmenityType> amenities, Weights weights) {
        // 가격은 DB만 써서 빠르다. 먼저 끝내 두면 입력이 잘못됐을 때 카카오 한도를 쓰기 전에 멈춘다.
        var price = priceService.evaluate(new PriceEvaluationRequest(request.lat(), request.lng(),
                request.bdMgtSn(), request.buildingType(), request.exclusiveArea(), request.areaBand(),
                request.deposit(), request.monthlyRent()));
        // 가격 서비스 내부의 내비DB 좌표가 아니라 요청의 카카오/핀 좌표만 외부 조회에 사용한다.
        // 출퇴근과 생활 편의는 서로 기다릴 필요가 없어 동시에 부른다.
        var commuteFuture = Parallel.start(() -> commuteService.evaluate(request.lat(), request.lng(), workplaceAddress));
        var amenity = amenityService.evaluate(request.lat(), request.lng(), amenities);
        var commute = Parallel.join(commuteFuture);
        var total = ScoreCalculator.total(price.priceScore(), commute.commuteScore(), amenity.amenityScore(),
                weights.price(), weights.commute(), weights.amenity()).orElse(null);
        return new TotalEvaluationResponse(total == null ? null : total.totalScore(),
                total == null ? null : total.displayScore(), total == null ? null : total.verdict(),
                price, commute, amenity, weights);
    }
}
