package com.livehere.backend.domain.auth;

import static org.assertj.core.api.Assertions.assertThat;

import com.livehere.backend.domain.auth.service.AuthService;
import com.livehere.backend.global.common.enums.Provider;
import com.livehere.backend.global.exception.BusinessException;
import com.livehere.backend.global.exception.ErrorCode;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestConstructor;

/** 테스트 트랜잭션 없이 실제 커밋으로 동시 refresh를 확인한다. */
@SpringBootTest(properties = "spring.docker.compose.enabled=false")
@TestConstructor(autowireMode = TestConstructor.AutowireMode.ALL)
class RefreshConcurrencyTest {

    private static final int THREADS = 8;
    private static final String PROVIDER_USER_ID = "race-refresh-user";

    private final AuthService authService;
    private final JdbcTemplate jdbcTemplate;

    RefreshConcurrencyTest(AuthService authService, JdbcTemplate jdbcTemplate) {
        this.authService = authService;
        this.jdbcTemplate = jdbcTemplate;
    }

    @AfterEach
    void cleanUp() {
        jdbcTemplate.update("DELETE FROM users WHERE provider_user_id = ?", PROVIDER_USER_ID);
    }

    @Test
    void sameRefreshTokenSucceedsOnlyOnceUnderConcurrentRequests() throws Exception {
        String token = authService.login(Provider.KAKAO, PROVIDER_USER_ID, "동시요청", null);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(THREADS);
        List<Future<ErrorCode>> results = new ArrayList<>();
        try {
            for (int i = 0; i < THREADS; i++) {
                Callable<ErrorCode> call = () -> {
                    start.await();
                    try {
                        authService.refresh(token);
                        return null;
                    } catch (BusinessException e) {
                        return e.getErrorCode();
                    }
                };
                results.add(pool.submit(call));
            }
            start.countDown();

            List<ErrorCode> outcomes = new ArrayList<>();
            for (Future<ErrorCode> result : results) {
                outcomes.add(result.get());
            }
            assertThat(outcomes).filteredOn(code -> code == null).hasSize(1);
            assertThat(outcomes).filteredOn(code -> code != null).hasSize(THREADS - 1)
                    .containsOnly(ErrorCode.UNAUTHORIZED);
        } finally {
            pool.shutdownNow();
        }
        // 성공한 한 건이 새로 발급한 토큰 1개만 남는다
        assertThat(jdbcTemplate.queryForObject("""
                SELECT count(*) FROM refresh_tokens t JOIN users u ON u.id = t.user_id
                WHERE u.provider_user_id = ?""", Long.class, PROVIDER_USER_ID)).isEqualTo(1);
    }
}
