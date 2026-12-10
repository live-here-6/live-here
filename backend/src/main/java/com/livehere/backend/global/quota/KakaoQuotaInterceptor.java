package com.livehere.backend.global.quota;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;

/** @KakaoQuota가 붙은 요청을 컨트롤러에 넘기기 전에 사람별 횟수를 센다 */
@RequiredArgsConstructor
public class KakaoQuotaInterceptor implements HandlerInterceptor {
    private final KakaoQuotaService quotaService;

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if (!(handler instanceof HandlerMethod method)) {
            return true;
        }
        KakaoQuota quota = method.getMethodAnnotation(KakaoQuota.class);
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        // 로그인하지 않은 요청은 보안 설정과 @LoginUser가 401로 막는다
        if (quota != null && authentication != null && authentication.getPrincipal() instanceof Long userId) {
            quotaService.consume(userId, quota.value());
        }
        return true;
    }
}
