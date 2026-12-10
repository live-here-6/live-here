package com.livehere.backend.domain.workplace.service;

import com.livehere.backend.domain.address.client.JusoClient;
import com.livehere.backend.domain.address.client.KakaoGeoClient;
import com.livehere.backend.domain.workplace.dto.WorkplaceCandidate;
import com.livehere.backend.global.common.Parallel;
import com.livehere.backend.global.exception.BusinessException;
import com.livehere.backend.global.exception.ErrorCode;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.stream.IntStream;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

/**
 * 온보딩 A1 회사 위치, 집 입력 주소 검색. 건물명, 도로명·지번 주소만 행안부로 찾는다.
 * shortcut: 회사 이름 검색은 안 된다(카카오 장소 결과를 행안부로 넘기지 않기 위해), 정식 출시 때 다시 본다
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class WorkplaceCandidateService {

    private final JusoClient jusoClient;
    private final KakaoGeoClient kakaoGeoClient;

    public List<WorkplaceCandidate> search(String query) {
        if (query == null || query.isBlank()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT);
        }
        List<JusoClient.Juso> found = jusoClient.search(query.strip());
        // 집 좌표(프론트)와 회사 좌표(출퇴근)를 이 도로명으로 카카오에서 찾는다. 못 찾는 주소(지하철 승강장 등)는 고를 수 없게 뺀다
        List<CompletableFuture<Boolean>> locatable = found.stream()
                .map(j -> Parallel.start(() -> locatable(j.roadAddr()))).toList();
        return IntStream.range(0, found.size())
                .filter(i -> Parallel.join(locatable.get(i)))
                .mapToObj(found::get)
                .map(j -> new WorkplaceCandidate(j.roadAddr(),
                        j.bdNm() == null || j.bdNm().isBlank() ? null : j.bdNm(), j.bdMgtSn()))
                .toList();
    }

    // 카카오가 한도 초과·오류면 확인할 수 없으니 남긴다 (검색 자체는 막지 않는다, 고른 뒤 화면에서 다시 확인한다)
    private boolean locatable(String roadAddr) {
        try {
            return kakaoGeoClient.addressToCoord(roadAddr).isPresent();
        } catch (RuntimeException e) {
            log.warn("주소 후보 카카오 확인 실패, 후보는 남김: {}", e.getClass().getSimpleName());
            return true;
        }
    }
}
