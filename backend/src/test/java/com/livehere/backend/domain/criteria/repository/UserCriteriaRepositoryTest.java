package com.livehere.backend.domain.criteria.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.livehere.backend.domain.criteria.entity.UserCriteria;
import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.global.common.enums.AmenityType;
import com.livehere.backend.global.common.enums.BuildingType;
import com.livehere.backend.global.common.enums.Preset;
import com.livehere.backend.global.common.enums.Provider;
import com.livehere.backend.global.config.JpaAuditingConfig;
import com.livehere.backend.global.exception.BusinessException;
import jakarta.persistence.EntityManager;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestConstructor;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(JpaAuditingConfig.class)
@TestConstructor(autowireMode = TestConstructor.AutowireMode.ALL)
class UserCriteriaRepositoryTest {

    private final UserCriteriaRepository repository;
    private final EntityManager entityManager;
    private final JdbcTemplate jdbc;

    UserCriteriaRepositoryTest(UserCriteriaRepository repository, EntityManager entityManager, JdbcTemplate jdbc) {
        this.repository = repository;
        this.entityManager = entityManager;
        this.jdbc = jdbc;
    }

    @Test
    void saveSharedIdAndChangeAmenityOrderWithoutChangingOtherFields() {
        User user = user();
        var criteria = repository.saveAndFlush(criteria(user, List.of(AmenityType.MART, AmenityType.PARK)));
        assertThat(criteria.getUserId()).isEqualTo(user.getId());
        assertThat(criteria.getUpdatedAt()).isNotNull();
        entityManager.clear();
        var found = repository.findById(user.getId()).orElseThrow();
        found.updateCriteria(found.getWorkplaceAddress(), found.getWorkplaceBuildingName(),
                found.getWorkplaceBuildingManagementNo(), found.getBuildingType(), found.getPreset(),
                found.getWeightPrice(), found.getWeightCommute(), found.getWeightAmenity(),
                List.of(AmenityType.PARK, AmenityType.MART));
        repository.flush();
        jdbc.execute("SET CONSTRAINTS ALL IMMEDIATE");
        entityManager.clear();
        assertThat(repository.findById(user.getId()).orElseThrow().getAmenities())
                .containsExactly(AmenityType.PARK, AmenityType.MART);
        assertThat(jdbc.queryForList("SELECT priority FROM user_criteria_amenities WHERE user_id = ? ORDER BY priority",
                Integer.class, user.getId())).containsExactly(1, 2);
    }

    @Test
    void deleteUserCascadesCriteriaAndAmenities() {
        User user = user();
        repository.saveAndFlush(criteria(user, List.of(AmenityType.MART)));
        jdbc.update("DELETE FROM users WHERE id = ?", user.getId());
        entityManager.clear();
        assertThat(repository.findById(user.getId())).isEmpty();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM user_criteria_amenities WHERE user_id = ?",
                Integer.class, user.getId())).isZero();
    }

    @Test
    void rejectDuplicateFacilitiesAndEmptyFacilitiesWithPositiveWeight() {
        User user = user();
        assertThatThrownBy(() -> criteria(user, List.of(AmenityType.MART, AmenityType.MART)))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> criteria(user, List.of())).isInstanceOf(BusinessException.class);
    }

    @Test
    void enforceWeightSumInDatabase() {
        User user = user();
        repository.saveAndFlush(criteria(user, List.of(AmenityType.MART)));
        assertThatThrownBy(() -> jdbc.update("UPDATE user_criteria SET weight_price = 0 WHERE user_id = ?", user.getId()))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    private User user() {
        var user = User.builder().nickname("기준테스트").provider(Provider.KAKAO)
                .providerUserId(java.util.UUID.randomUUID().toString()).build();
        entityManager.persist(user);
        return user;
    }

    private UserCriteria criteria(User user, List<AmenityType> amenities) {
        return UserCriteria.builder().user(user).workplaceAddress("테스트 도로 1")
                .workplaceBuildingName(null).workplaceBuildingManagementNo("1".repeat(25))
                .buildingType(BuildingType.VILLA).preset(Preset.CUSTOM)
                .weightPrice((short) 40).weightCommute((short) 35).weightAmenity((short) 25)
                .amenities(amenities).build();
    }
}
