package com.livehere.backend.domain.workplace.controller;

import com.livehere.backend.domain.workplace.dto.WorkplaceCandidate;
import com.livehere.backend.domain.workplace.service.WorkplaceCandidateService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import com.livehere.backend.global.exception.ErrorResponseDto;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@SecurityRequirement(name = "bearerAuth")
@ApiResponses({
    @ApiResponse(responseCode = "200", description = "검색 결과. 검색어 오류 또는 결과 없음은 빈 배열", content = @Content(mediaType = "application/json", array = @ArraySchema(schema = @Schema(implementation = WorkplaceCandidate.class)))),
    @ApiResponse(responseCode = "400", description = "INVALID_INPUT: 빈 검색어", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
    @ApiResponse(responseCode = "401", description = "UNAUTHORIZED / TOKEN_EXPIRED", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
    @ApiResponse(responseCode = "500", description = "INTERNAL_ERROR: 행안부 키·서버 오류", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class)))
})
@RestController
@RequestMapping("/api/workplace-candidates")
@RequiredArgsConstructor
@Tag(name = "Workplace", description = "회사 위치 검색")
public class WorkplaceCandidateController {

    private final WorkplaceCandidateService workplaceCandidateService;

    @GetMapping
    @Operation(summary = "회사 위치 검색", description = "건물명이나 도로명·지번 주소로 행안부 주소를 찾습니다(최대 10개). "
            + "카카오 주소 검색으로 위치를 찾을 수 없는 주소(지하철 승강장 등)는 뺍니다. "
            + "고른 값을 그대로 나의 기준 workplace로 저장합니다. 회사 이름 검색은 지원하지 않으며, 맞는 주소가 없거나 "
            + "검색어가 너무 짧으면 빈 목록입니다.")
    public List<WorkplaceCandidate> search(@RequestParam String query) {
        return workplaceCandidateService.search(query);
    }
}
