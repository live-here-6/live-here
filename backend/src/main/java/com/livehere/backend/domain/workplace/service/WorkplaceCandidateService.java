package com.livehere.backend.domain.workplace.service;

import com.livehere.backend.domain.address.client.JusoClient;
import com.livehere.backend.domain.workplace.dto.WorkplaceCandidate;
import com.livehere.backend.global.exception.BusinessException;
import com.livehere.backend.global.exception.ErrorCode;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * 온보딩 A1 회사 위치 검색. 건물명, 도로명·지번 주소만 행안부로 찾는다.
 * shortcut: 회사 이름 검색은 안 된다(카카오 장소 결과를 행안부로 넘기지 않기 위해), 정식 출시 때 다시 본다
 */
@Service
@RequiredArgsConstructor
public class WorkplaceCandidateService {

    private final JusoClient jusoClient;

    public List<WorkplaceCandidate> search(String query) {
        if (query == null || query.isBlank()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT);
        }
        return jusoClient.search(query.strip()).stream()
                .map(j -> new WorkplaceCandidate(j.roadAddr(),
                        blankToNull(j.bdNm()), j.bdMgtSn(), blankToNull(j.jibunAddr())))
                .toList();
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }
}
