package com.livehere.backend.domain.auth.config;

import com.livehere.backend.domain.auth.jwt.JwtAuthenticationEntryPoint;
import com.livehere.backend.domain.auth.jwt.JwtAuthenticationFilter;
import com.livehere.backend.domain.auth.jwt.JwtProvider;
import com.livehere.backend.domain.auth.oauth.OAuth2LoginSuccessHandler;
import java.time.Clock;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration
public class SecurityConfig {

    @Bean
    Clock clock() {
        return Clock.systemUTC();
    }

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, JwtProvider jwtProvider,
            JwtAuthenticationEntryPoint entryPoint, OAuth2LoginSuccessHandler successHandler,
            @Value("${app.frontend-url}") String frontendUrl) throws Exception {
        return http
                // access는 Authorization 헤더, refresh 쿠키는 SameSite=Lax라 CSRF 토큰을 쓰지 않는다
                .csrf(csrf -> csrf.disable())
                .httpBasic(basic -> basic.disable())
                .formLogin(form -> form.disable())
                .logout(logout -> logout.disable())
                // OAuth 로그인 중 state 저장에만 세션을 쓰고, 로그인 상태는 세션에 두지 않는다
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.GET, "/actuator/health", "/actuator/prometheus")
                        .access((authentication, context) -> new AuthorizationDecision(
                                "127.0.0.1".equals(context.getRequest().getRemoteAddr())))
                        .requestMatchers("/actuator", "/actuator/**").denyAll()
                        .requestMatchers(HttpMethod.GET, "/api/health").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/auth/refresh", "/api/auth/logout").permitAll()
                        // 카카오 연결 해제 웹훅. 로그인 대신 어드민 키 헤더로 확인한다
                        .requestMatchers("/api/auth/kakao/unlink").permitAll()
                        .requestMatchers("/oauth2/**", "/login/oauth2/**", "/error").permitAll()
                        // springdoc은 local 프로필에서만 켜지고, 그 밖에서는 404
                        .requestMatchers("/swagger-ui.html", "/swagger-ui/**", "/v3/api-docs/**").permitAll()
                        .anyRequest().authenticated())
                .oauth2Login(oauth -> oauth
                        .successHandler(successHandler)
                        .failureHandler((request, response, exception) ->
                                response.sendRedirect(frontendUrl + "/auth/callback?error=login_failed")))
                .exceptionHandling(ex -> ex.authenticationEntryPoint(entryPoint))
                .addFilterBefore(new JwtAuthenticationFilter(jwtProvider), UsernamePasswordAuthenticationFilter.class)
                .build();
    }
}
