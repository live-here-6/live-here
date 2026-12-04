package com.livehere.backend.domain.address.service;

import com.livehere.backend.domain.address.client.JusoClient;
import com.livehere.backend.domain.address.client.KakaoGeoClient;
import com.livehere.backend.global.exception.BusinessException;
import com.livehere.backend.global.exception.ErrorCode;
import java.util.Arrays;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * 핀으로 평가한 집을 저장할 때 고를 행안부 주소 후보.
 * 핀 좌표를 카카오로 주소로 바꿔 행안부 검색어로만 쓴다. 좌표와 카카오 결과는 저장하지 않는다.
 */
@Service
@RequiredArgsConstructor
public class AddressCandidateService {

    private final KakaoGeoClient kakaoGeoClient;
    private final JusoClient jusoClient;

    public List<AddressCandidate> findNear(double lat, double lng) {
        if (!Double.isFinite(lat) || !Double.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
            throw new BusinessException(ErrorCode.INVALID_INPUT);
        }
        return kakaoGeoClient.coordToAddress(lat, lng).map(this::search).orElse(List.of());
    }

    // 지번으로 찾으면 그 필지의 건물이 모두 나온다. 지번으로 못 찾으면 도로명으로 한 번 더
    private List<AddressCandidate> search(KakaoGeoClient.Addresses addresses) {
        for (String keyword : Arrays.asList(addresses.jibunAddress(), addresses.roadAddress())) {
            if (keyword == null || keyword.isBlank()) {
                continue;
            }
            List<AddressCandidate> found = jusoClient.search(keyword).stream()
                    .map(j -> new AddressCandidate(j.roadAddr(), j.jibunAddr(),
                            j.bdNm() == null || j.bdNm().isBlank() ? null : j.bdNm(), j.bdMgtSn()))
                    .toList();
            if (!found.isEmpty()) {
                return found;
            }
        }
        return List.of();
    }
}
