package com.livehere.backend.domain.evaluation;

import com.livehere.backend.domain.criteria.entity.UserCriteria;
import com.livehere.backend.domain.criteria.dto.CriteriaRequest;
import com.livehere.backend.domain.criteria.repository.UserCriteriaRepository;
import com.livehere.backend.domain.evaluation.dto.SavedEvaluationRequest;
import com.livehere.backend.domain.evaluation.repository.EvaluationRepository;
import com.livehere.backend.domain.evaluation.service.SavedEvaluationService;
import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.domain.user.repository.UserRepository;
import com.livehere.backend.global.common.enums.*;
import com.livehere.backend.global.exception.BusinessException;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = "spring.docker.compose.enabled=false")
class SavedEvaluationConcurrencyTest {
    @Autowired private UserRepository users;
    @Autowired private UserCriteriaRepository criteria;
    @Autowired private EvaluationRepository repository;
    @Autowired private SavedEvaluationService service;

    @ParameterizedTest
    @ValueSource(ints = {0, 99})
    void concurrentSavesRespectDuplicateAndLimit(int initial) throws Exception {
        var user = users.saveAndFlush(User.builder().nickname("동시 저장").provider(Provider.KAKAO)
                .providerUserId("saved-concurrent-" + UUID.randomUUID()).build());
        try {
            criteria.saveAndFlush(UserCriteria.builder().user(user).workplaceAddress("회사")
                    .workplaceBuildingManagementNo("2".repeat(25)).buildingType(BuildingType.VILLA)
                    .preset(Preset.CUSTOM).weightPrice((short)50).weightCommute((short)50).weightAmenity((short)0)
                    .amenities(List.of()).build());
            for (int i = 0; i < initial; i++) {
                service.save(user.getId(), request(i));
            }
            try (var executor = Executors.newFixedThreadPool(2)) {
                var ready = new CountDownLatch(2);
                var start = new CountDownLatch(1);
                var tasks = List.of(1000, initial == 0 ? 1000 : 1001).stream().map(deposit ->
                        executor.submit(() -> {
                            ready.countDown();
                            if (!start.await(10, TimeUnit.SECONDS)) {
                                throw new IllegalStateException("동시 시작 실패");
                            }
                            try {
                                service.save(user.getId(), request(deposit));
                                return "CREATED";
                            } catch (BusinessException failure) {
                                return failure.getErrorCode().getCode();
                            }
                        })).toList();
                assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
                start.countDown();
                var results = List.of(tasks.get(0).get(30, TimeUnit.SECONDS), tasks.get(1).get(30, TimeUnit.SECONDS));
                assertThat(results).containsExactlyInAnyOrder("CREATED",
                        initial == 0 ? "EVALUATION_ALREADY_EXISTS" : "EVALUATION_LIMIT_EXCEEDED");
            }
            assertThat(repository.countByUserId(user.getId())).isEqualTo(initial + 1);
        } finally {
            users.deleteById(user.getId());
        }
    }

    private SavedEvaluationRequest request(int deposit) {
        return new SavedEvaluationRequest("집", null, "1".repeat(25), BuildingType.VILLA,
                deposit, 50, new BigDecimal("24"), null, new CriteriaRequest.Weights((short)50, (short)50, (short)0), Preset.CUSTOM);
    }
}
