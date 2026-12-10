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
    private static final String CONSUMED = KakaoQuotaInterceptor.class.getName() + ".consumed";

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
            request.setAttribute(CONSUMED, userId);
        }
        return true;
    }

    /**
     * 4xx(입력 오류, 기준 없음, 없는 기록, 주소 못 찾음)는 길찾기 전에 끝나서 센 것을 돌려준다.
     * 5xx는 카카오를 이미 불렀을 수 있어 그대로 센다
     */
    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler,
            Exception ex) {
        if (request.getAttribute(CONSUMED) instanceof Long userId
                && handler instanceof HandlerMethod method
                && response.getStatus() >= 400 && response.getStatus() < 500) {
            KakaoQuota quota = method.getMethodAnnotation(KakaoQuota.class);
            if (quota != null) {
                quotaService.refund(userId, quota.value());
            }
        }
    }
}
