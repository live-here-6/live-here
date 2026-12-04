package com.livehere.backend.domain.evaluation.service;

import com.livehere.backend.domain.address.client.KakaoGeoClient;
import com.livehere.backend.domain.evaluation.dto.TotalEvaluationRequest;
import com.livehere.backend.domain.evaluation.dto.TotalEvaluationResponse;
import com.livehere.backend.global.exception.BusinessException;
import com.livehere.backend.global.exception.ErrorCode;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;

@Service
@RequiredArgsConstructor
public class SavedEvaluationRecheckService {
    private final SavedEvaluationService savedService;
    private final KakaoGeoClient kakaoGeoClient;
    private final TotalEvaluationService totalService;

    public TotalEvaluationResponse reevaluate(Long userId, UUID id) {
        // 소유권 검증과 입력 사본 조회 트랜잭션이 끝난 뒤 외부 API를 호출한다.
        var saved = savedService.get(userId, id);
        var house = saved.house();
        var criteria = saved.criteria();
        var coords = houseCoordinates(house.address());
        var request = new TotalEvaluationRequest(coords.lat(), coords.lng(), house.bdMgtSn(),
                house.buildingType(), house.deposit(), house.monthlyRent(), house.exclusiveArea(), house.areaBand());
        // 내비DB 좌표는 가격 서비스 내부 전용이다. 외부 호출에는 카카오에서 변환한 좌표만 넘긴다.
        return totalService.evaluate(request, criteria.workplace().address(), criteria.amenities(), criteria.weights());
    }

    private KakaoGeoClient.LatLng houseCoordinates(String address) {
        try {
            var coords = kakaoGeoClient.addressToCoord(address)
                    .orElseThrow(() -> new BusinessException(ErrorCode.REEVALUATION_ADDRESS_NOT_FOUND));
            if (!Double.isFinite(coords.lat()) || !Double.isFinite(coords.lng())
                    || Math.abs(coords.lat()) > 90 || Math.abs(coords.lng()) > 180) {
                throw new IllegalStateException("주소 변환 좌표 형식 오류");
            }
            return coords;
        } catch (HttpClientErrorException e) {
            if (e.getStatusCode().isSameCodeAs(HttpStatus.TOO_MANY_REQUESTS)) {
                throw new BusinessException(ErrorCode.REEVALUATION_UNAVAILABLE);
            }
            throw e;
        }
    }
}
