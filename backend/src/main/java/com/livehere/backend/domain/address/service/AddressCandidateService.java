package com.livehere.backend.domain.address.service;

import com.livehere.backend.domain.address.client.JusoClient;
import com.livehere.backend.domain.address.client.KakaoGeoClient;
import com.livehere.backend.global.exception.BusinessException;
import com.livehere.backend.global.exception.ErrorCode;
import java.util.Arrays;
import java.util.List;
import java.util.Objects;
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

    // 지번으로 찾으면 그 필지의 건물이 모두 나온다. 지번으로 못 찾으면 도로명으로 한 번 더.
    // 키워드 검색은 비슷한 지번(1522-220 등)도 돌려줄 수 있어 핀이 놓인 필지와 같은 것만 남긴다
    private List<AddressCandidate> search(KakaoGeoClient.Addresses addresses) {
        for (String keyword : Arrays.asList(addresses.jibunAddress(), addresses.roadAddress())) {
            if (keyword == null || keyword.isBlank()) {
                continue;
            }
            List<AddressCandidate> found = jusoClient.search(keyword).stream()
                    .filter(j -> sameParcel(addresses.parcel(), j))
                    .map(j -> new AddressCandidate(j.roadAddr(), j.jibunAddr(),
                            j.bdNm() == null || j.bdNm().isBlank() ? null : j.bdNm(), j.bdMgtSn()))
                    .toList();
            if (!found.isEmpty()) {
                return found;
            }
        }
        return List.of();
    }

    // 시도 이름은 카카오("서울")와 행안부("서울특별시") 표기가 달라 비교하지 않는다. 검색어에 시도가 들어간다
    static boolean sameParcel(KakaoGeoClient.Parcel parcel, JusoClient.Juso juso) {
        return Objects.equals(parcel.sggName(), juso.sggNm())
                && Objects.equals(parcel.dongName(), juso.emdNm())
                && parcel.mountain() == "1".equals(juso.mtYn())
                && String.valueOf(parcel.mainNo()).equals(juso.lnbrMnnm())
                && String.valueOf(parcel.subNo()).equals(juso.lnbrSlno());
    }
}
