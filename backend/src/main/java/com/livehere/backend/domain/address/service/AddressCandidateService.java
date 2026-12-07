package com.livehere.backend.domain.address.service;

import com.livehere.backend.domain.address.client.JusoClient;
import com.livehere.backend.domain.address.client.KakaoGeoClient;
import com.livehere.backend.global.exception.BusinessException;
import com.livehere.backend.global.exception.ErrorCode;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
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

    // 지번으로 찾으면 그 필지의 건물이 모두 나온다. 지번으로 못 찾거나 찾은 주소가 모두 카카오로
    // 좌표를 못 찾는 주소면 도로명으로 한 번 더.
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
            List<AddressCandidate> usable = locatable(found);
            if (!usable.isEmpty()) {
                return usable;
            }
        }
        return List.of();
    }

    // 저장한 집 다시 확인은 저장한 주소를 카카오로 좌표로 바꾼다. 카카오가 못 찾는 주소(예: 망원역지하1층통로 23)는
    // 저장해도 다시 확인할 수 없어 뺀다. 같은 주소는 한 번만 묻고, 좌표는 확인만 하고 버린다
    private List<AddressCandidate> locatable(List<AddressCandidate> candidates) {
        Map<String, Boolean> located = new HashMap<>();
        return candidates.stream()
                .filter(c -> located.computeIfAbsent(savedAddress(c),
                        address -> kakaoGeoClient.addressToCoord(address).isPresent()))
                .toList();
    }

    // 프론트는 도로명 주소를, 없으면 지번 주소를 저장한다 (api/address.ts candidateAddress)
    private static String savedAddress(AddressCandidate candidate) {
        return candidate.roadAddress() != null ? candidate.roadAddress() : candidate.jibunAddress();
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
