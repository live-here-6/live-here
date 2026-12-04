package com.livehere.backend.domain.criteria.controller;

import com.livehere.backend.domain.auth.resolver.LoginUser;
import com.livehere.backend.domain.criteria.dto.CriteriaRequest;
import com.livehere.backend.domain.criteria.dto.CriteriaResponse;
import com.livehere.backend.domain.criteria.dto.CriteriaRequestValidator;
import com.livehere.backend.domain.criteria.service.UserCriteriaService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.WebDataBinder;
import org.springframework.web.bind.annotation.InitBinder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/me/criteria")
@RequiredArgsConstructor
@Tag(name = "Criteria", description = "내 기준")
public class UserCriteriaController {

    private final UserCriteriaService criteriaService;
    private final CriteriaRequestValidator criteriaRequestValidator;

    @InitBinder
    void initBinder(WebDataBinder binder) {
        binder.addValidators(criteriaRequestValidator);
    }

    @GetMapping
    @Operation(summary = "내 기준 조회", description = "로그인한 사용자의 현재 기준. 등록 전이면 404 CRITERIA_NOT_FOUND.")
    public CriteriaResponse get(@LoginUser Long userId) {
        return criteriaService.get(userId);
    }

    @PutMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "내 기준 저장", description = "최초 등록 및 전체 교체 수정. 회사 주소와 건물관리번호만 저장하며 좌표는 저장하지 않습니다.")
    public void save(@LoginUser Long userId, @Valid @RequestBody CriteriaRequest request) {
        criteriaService.save(userId, request);
    }
}
