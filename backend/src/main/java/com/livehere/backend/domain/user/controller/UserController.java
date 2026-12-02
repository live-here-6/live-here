package com.livehere.backend.domain.user.controller;

import com.livehere.backend.domain.auth.resolver.LoginUser;
import com.livehere.backend.domain.user.dto.MeResponse;
import com.livehere.backend.domain.user.service.UserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/me")
@RequiredArgsConstructor
@Tag(name = "User", description = "내 정보")
public class UserController {

    private final UserService userService;

    @GetMapping
    @Operation(summary = "내 정보", description = "로그인한 사용자의 정보와 기준 저장 여부를 돌려줍니다. 로그인하지 않았으면 401.")
    public MeResponse getMe(@LoginUser Long userId) {
        return userService.getMe(userId);
    }
}
