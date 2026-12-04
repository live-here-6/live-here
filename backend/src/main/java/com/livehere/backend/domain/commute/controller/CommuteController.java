package com.livehere.backend.domain.commute.controller;

import com.livehere.backend.domain.auth.resolver.LoginUser;
import com.livehere.backend.domain.commute.service.Commute;
import com.livehere.backend.domain.commute.service.CommuteService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/commutes")
@RequiredArgsConstructor
@Tag(name = "Commute", description = "출퇴근 시간")
public class CommuteController {

    private final CommuteService commuteService;

    @GetMapping
    @Operation(summary = "출퇴근 시간", description = "집(from)에서 나의 기준의 직장까지 대중교통 평균 시간(걷는 시간 포함)과 "
            + "출퇴근 점수를 돌려줍니다. 경로가 없으면 모든 값이 null입니다. 나의 기준이 없으면 404 CRITERIA_NOT_FOUND.")
    public Commute commute(@LoginUser Long userId, @RequestParam double fromLat, @RequestParam double fromLng) {
        return commuteService.evaluateForUser(userId, fromLat, fromLng);
    }
}
