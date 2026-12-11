package com.livehere.backend.domain.auth.controller;

import com.livehere.backend.domain.user.service.UserService;
import io.swagger.v3.oas.annotations.Hidden;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 카카오 연결 해제 웹훅. 사용자가 카카오계정 설정에서 우리 앱 연결을 끊거나 카카오계정을 탈퇴하면
 * 카카오가 부른다 (카카오 콘솔 [앱] > [웹훅] > [연결 해제 웹훅]에 https://livehere.site/api/auth/kakao/unlink 등록).
 * 카카오가 보낸 요청인지는 Authorization: KakaoAK {어드민 키} 헤더로 확인한다.
 * 카카오 요구사항: 3초 안에 200, 사용자가 없어도 200
 */
@Slf4j
@Hidden
@RestController
public class KakaoUnlinkWebhookController {

    private final UserService userService;
    private final byte[] expectedAuthorization;

    public KakaoUnlinkWebhookController(UserService userService,
            @Value("${app.kakao.admin-key:}") String adminKey) {
        this.userService = userService;
        // 키가 없으면(로컬) 어떤 요청도 통과시키지 않는다
        this.expectedAuthorization = adminKey.isBlank() ? null
                : ("KakaoAK " + adminKey).getBytes(StandardCharsets.UTF_8);
    }

    @RequestMapping(path = "/api/auth/kakao/unlink", method = {RequestMethod.GET, RequestMethod.POST})
    public ResponseEntity<Void> unlinked(
            @RequestHeader(name = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestParam(name = "user_id", required = false) String kakaoUserId,
            @RequestParam(name = "referrer_type", required = false) String referrerType) {
        if (!fromKakao(authorization)) {
            return ResponseEntity.status(401).build();
        }
        if (kakaoUserId != null && !kakaoUserId.isBlank()) {
            userService.deleteByKakaoUserId(kakaoUserId);
            log.info("카카오 연결 해제 웹훅으로 계정 삭제 처리 ({})", referrerType);
        }
        return ResponseEntity.ok().build();
    }

    private boolean fromKakao(String authorization) {
        return expectedAuthorization != null && authorization != null
                && MessageDigest.isEqual(expectedAuthorization, authorization.getBytes(StandardCharsets.UTF_8));
    }
}
