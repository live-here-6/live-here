package com.livehere.backend.domain.criteria.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.livehere.backend.domain.criteria.dto.CriteriaRequest;
import com.livehere.backend.domain.criteria.repository.UserCriteriaRepository;
import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.domain.user.repository.UserRepository;
import com.livehere.backend.global.common.enums.AmenityType;
import com.livehere.backend.global.common.enums.BuildingType;
import com.livehere.backend.global.common.enums.Preset;
import com.livehere.backend.global.common.enums.Provider;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.TestConstructor;

@SpringBootTest(properties = "spring.docker.compose.enabled=false")
@TestConstructor(autowireMode = TestConstructor.AutowireMode.ALL)
class UserCriteriaConcurrencyTest {

    private final UserCriteriaService criteriaService;
    private final UserCriteriaRepository criteriaRepository;
    private final UserRepository userRepository;

    UserCriteriaConcurrencyTest(UserCriteriaService criteriaService, UserCriteriaRepository criteriaRepository,
            UserRepository userRepository) {
        this.criteriaService = criteriaService;
        this.criteriaRepository = criteriaRepository;
        this.userRepository = userRepository;
    }

    @Test
    void concurrentFirstSavesBothSucceedAndLeaveOneCriteria() throws Exception {
        User user = userRepository.saveAndFlush(User.builder().nickname("동시기준")
                .provider(Provider.KAKAO).providerUserId("criteria-concurrent-" + UUID.randomUUID()).build());
        CriteriaRequest request = new CriteriaRequest(
                new CriteriaRequest.Workplace("테스트 도로 1", null, "1".repeat(25)),
                BuildingType.VILLA, List.of(AmenityType.MART), Preset.CUSTOM,
                new CriteriaRequest.Weights((short) 40, (short) 35, (short) 25));
        try (var executor = Executors.newFixedThreadPool(2)) {
            CountDownLatch ready = new CountDownLatch(2);
            CountDownLatch start = new CountDownLatch(1);
            var tasks = List.of(1, 2).stream().map(ignored -> executor.submit(() -> {
                ready.countDown();
                if (!start.await(10, TimeUnit.SECONDS)) {
                    throw new IllegalStateException("동시 요청 시작 시간 초과");
                }
                criteriaService.save(user.getId(), request);
                return true;
            })).toList();
            assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            for (var task : tasks) {
                assertThat(task.get(20, TimeUnit.SECONDS)).isTrue();
            }
            assertThat(criteriaRepository.findById(user.getId())).isPresent();
            assertThat(criteriaService.get(user.getId()).amenities()).containsExactly(AmenityType.MART);
        } finally {
            userRepository.deleteById(user.getId());
        }
    }
}
