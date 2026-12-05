package com.livehere.backend.domain.evaluation;

import com.livehere.backend.domain.criteria.entity.UserCriteria;
import com.livehere.backend.domain.criteria.repository.UserCriteriaRepository;
import com.livehere.backend.domain.evaluation.service.SavedEvaluationService;
import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.domain.user.repository.UserRepository;
import com.livehere.backend.global.common.enums.*;
import jakarta.persistence.EntityManager;
import jakarta.persistence.EntityManagerFactory;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;
import static org.assertj.core.api.Assertions.assertThat;

/**
 * 저장한 집의 시설 목록(evaluation_amenities)은 지연 로딩 컬렉션이다.
 * 건마다 따로 읽으면 저장 N건에 쿼리가 N개 더 나가므로(N+1), 저장 건수와 상관없이 쿼리 수가 일정한지 본다.
 */
@SpringBootTest(properties = {"spring.docker.compose.enabled=false",
        "spring.jpa.properties.hibernate.generate_statistics=true"})
@Transactional
class SavedEvaluationQueryCountTest {
    private static final int SAVED = 30;

    @Autowired private UserRepository users;
    @Autowired private UserCriteriaRepository criteria;
    @Autowired private SavedEvaluationService service;
    @Autowired private EntityManager em;
    @Autowired private EntityManagerFactory emf;
    private User user;
    private Statistics stats;
    private List<UUID> savedIds;

    @BeforeEach
    void setup() {
        user = users.save(User.builder().nickname("쿼리").provider(Provider.KAKAO)
                .providerUserId("query-count-" + UUID.randomUUID()).build());
        criteria.save(UserCriteria.builder().user(user).workplaceAddress("회사 도로 2")
                .workplaceBuildingManagementNo("2".repeat(25)).buildingType(BuildingType.VILLA)
                .preset(Preset.CUSTOM).weightPrice((short)40).weightCommute((short)35).weightAmenity((short)25)
                .amenities(List.of(AmenityType.MART, AmenityType.PARK)).build());
        savedIds = new ArrayList<>();
        for (int i = 0; i < SAVED; i++) {
            savedIds.add(service.save(user.getId(), SavedEvaluationApiTest.request(1000 + i)).id());
        }
        em.flush();
        em.clear();
        stats = emf.unwrap(SessionFactory.class).getStatistics();
        stats.clear();
    }

    @Test
    void savingDoesNotQueryAmenitiesPerSavedHome() {
        service.save(user.getId(), SavedEvaluationApiTest.request(5000));
        em.flush();

        // 시설 컬렉션 초기화가 저장된 집 수(30)만큼이 아니라 IN 쿼리 한 번이어야 한다
        assertThat(stats.getCollectionFetchCount()).isLessThanOrEqualTo(2);
        assertThat(stats.getPrepareStatementCount()).isLessThan(SAVED);
    }

    @Test
    void listingDoesNotQueryAmenitiesPerSavedHome() {
        service.list(user.getId(), 0, SAVED);

        assertThat(stats.getCollectionFetchCount()).isLessThanOrEqualTo(1);
        assertThat(stats.getPrepareStatementCount()).isLessThan(SAVED);
    }

    @Test
    void deletingSelectedHomesDoesNotQueryPerHome() {
        service.delete(user.getId(), savedIds);
        em.flush();

        // 소유 확인과 삭제를 집마다 따로 하지 않고 한 번에 한다 (선택 삭제 30건)
        assertThat(stats.getPrepareStatementCount()).isLessThan(SAVED);
        assertThat(service.list(user.getId(), 0, SAVED).totalElements()).isZero();
    }
}
