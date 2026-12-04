package com.livehere.backend.domain.workplace.controller;

import com.livehere.backend.domain.workplace.service.WorkplaceCandidate;
import com.livehere.backend.domain.workplace.service.WorkplaceCandidateService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/workplace-candidates")
@RequiredArgsConstructor
@Tag(name = "Workplace", description = "회사 위치 검색")
public class WorkplaceCandidateController {

    private final WorkplaceCandidateService workplaceCandidateService;

    @GetMapping
    @Operation(summary = "회사 위치 검색", description = "건물명이나 도로명·지번 주소로 행안부 주소를 찾습니다(최대 10개). "
            + "고른 값을 그대로 나의 기준 workplace로 저장합니다. 회사 이름 검색은 지원하지 않으며, 맞는 주소가 없거나 "
            + "검색어가 너무 짧으면 빈 목록입니다.")
    public List<WorkplaceCandidate> search(@RequestParam String query) {
        return workplaceCandidateService.search(query);
    }
}
