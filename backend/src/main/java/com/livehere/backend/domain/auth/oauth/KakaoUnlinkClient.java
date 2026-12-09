package com.livehere.backend.domain.auth.oauth;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;

/**
 * 카카오 연결 끊기(unlink). 탈퇴한 사용자를 카카오 쪽에서도 우리 앱과 끊어서, 다시 로그인하면 동의 화면부터 나오게 한다.
 * 사용자 토큰을 저장하지 않으므로 어드민 키 + 회원번호(target_id) 방식으로 부른다.
 * 실패해도 예외를 올리지 않는다: 우리 DB 탈퇴는 이미 끝났고, 연결 끊기 때문에 탈퇴가 막히면 안 된다
 */
@Slf4j
@Component
public class KakaoUnlinkClient {

    private final RestClient restClient;
    private final boolean enabled;

    public KakaoUnlinkClient(RestClient.Builder builder, @Value("${app.kakao.admin-key:}") String adminKey) {
        this.enabled = !adminKey.isBlank();
        this.restClient = builder.baseUrl("https://kapi.kakao.com")
                .defaultHeader("Authorization", "KakaoAK " + adminKey).build();
    }

    /** 연결을 끊었으면 true. 어드민 키가 없거나(로컬) 카카오 호출이 실패하면 로그만 남기고 false */
    public boolean unlink(String kakaoUserId) {
        if (!enabled) {
            log.info("KAKAO_ADMIN_KEY가 없어 카카오 연결 끊기를 건너뜀");
            return false;
        }
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("target_id_type", "user_id");
        form.add("target_id", kakaoUserId);
        try {
            restClient.post().uri("/v1/user/unlink")
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form)
                    .retrieve().toBodilessEntity();
            return true;
        } catch (RuntimeException e) {
            // 회원번호는 개인 식별에 쓰일 수 있어 로그에 남기지 않는다
            log.warn("카카오 연결 끊기 실패: {}", e.getMessage());
            return false;
        }
    }
}
