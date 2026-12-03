package com.livehere.backend.domain.evaluation.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.livehere.backend.domain.evaluation.entity.Evaluation;
import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.global.common.enums.AmenityType;
import com.livehere.backend.global.common.enums.AreaBand;
import com.livehere.backend.global.common.enums.BuildingType;
import com.livehere.backend.global.common.enums.Preset;
import com.livehere.backend.global.common.enums.Provider;
import com.livehere.backend.global.config.JpaAuditingConfig;
import com.livehere.backend.global.exception.BusinessException;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestConstructor;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(JpaAuditingConfig.class)
@TestConstructor(autowireMode = TestConstructor.AutowireMode.ALL)
class EvaluationRepositoryTest {

    private final EvaluationRepository repository;
    private final EntityManager entityManager;
    private final JdbcTemplate jdbc;

    EvaluationRepositoryTest(EvaluationRepository repository, EntityManager entityManager, JdbcTemplate jdbc) {
        this.repository = repository;
        this.entityManager = entityManager;
        this.jdbc = jdbc;
    }

    @Test
    void saveInputSnapshotAndScopeReadsAndDeletesToOwner() {
        User owner = user();
        User other = user();
        var selected = new ArrayList<>(List.of(AmenityType.MART, AmenityType.PARK));
        var saved = repository.saveAndFlush(evaluation(owner).amenities(selected).build());
        selected.clear();
        entityManager.clear();
        var found = repository.findByPublicIdAndUserId(saved.getPublicId(), owner.getId()).orElseThrow();
        assertThat(found.getAmenities()).containsExactly(AmenityType.MART, AmenityType.PARK);
        assertThat(found.getCreatedAt()).isNotNull();
        assertThat(found.getDeposit()).isEqualTo(1000);
        assertThat(found.getExclusiveArea()).isEqualByComparingTo("24.50");
        assertThat(found.getWorkplaceAddress()).isEqualTo("테스트 회사 도로 1");
        assertThat(repository.findByPublicIdAndUserId(saved.getPublicId(), other.getId())).isEmpty();
        assertThat(repository.findAllByUserIdOrderByCreatedAtDescIdDesc(other.getId(), PageRequest.of(0, 10))).isEmpty();
        assertThat(repository.deleteByPublicIdAndUserId(saved.getPublicId(), other.getId())).isZero();
        assertThat(repository.countByUserId(owner.getId())).isEqualTo(1);
        assertThat(repository.deleteByPublicIdAndUserId(saved.getPublicId(), owner.getId())).isEqualTo(1);
        repository.flush();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM evaluation_amenities WHERE evaluation_id = ?",
                Integer.class, saved.getId())).isZero();
    }

    @Test
    void deleteUserCascadesAllSavedInputs() {
        User owner = user();
        var saved = repository.saveAndFlush(evaluation(owner).exclusiveArea(null).areaBand(AreaBand.SMALL).build());
        jdbc.update("DELETE FROM users WHERE id = ?", owner.getId());
        entityManager.clear();
        assertThat(repository.findById(saved.getId())).isEmpty();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM evaluation_amenities WHERE evaluation_id = ?",
                Integer.class, saved.getId())).isZero();
    }

    @Test
    void rejectAmbiguousAreaAndNegativeMoney() {
        User owner = user();
        assertThatThrownBy(() -> evaluation(owner).areaBand(AreaBand.SMALL).build())
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> evaluation(owner).deposit(-1).build()).isInstanceOf(BusinessException.class);
        var saved = repository.saveAndFlush(evaluation(owner).build());
        assertThatThrownBy(() -> jdbc.update("UPDATE evaluations SET area_band = 'SMALL' WHERE id = ?", saved.getId()))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void schemaHasNoCoordinatesOrEvaluationResults() {
        List<String> columns = jdbc.queryForList("""
                SELECT column_name FROM information_schema.columns
                WHERE table_schema = current_schema() AND table_name = 'evaluations'
                """, String.class);
        assertThat(columns).contains("address", "building_management_no", "weight_price", "created_at")
                .doesNotContain("lat", "lng", "workplace_lat", "workplace_lng", "price_score", "commute_score",
                        "amenity_score", "total_score", "verdict", "evidence");
    }

    @Test
    void rejectSavingPinWithoutSelectedAddress() {
        User owner = user();
        assertThatThrownBy(() -> evaluation(owner).address(null).build()).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> evaluation(owner).address(" ").build()).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> evaluation(owner).buildingManagementNo(null).build())
                .isInstanceOf(BusinessException.class);
        var saved = repository.saveAndFlush(evaluation(owner).build());
        assertThatThrownBy(() -> jdbc.update(
                "UPDATE evaluations SET building_management_no = NULL WHERE id = ?", saved.getId()))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @ParameterizedTest
    @ValueSource(strings = {"10", "150"})
    void acceptAreaBoundaries(String area) {
        var saved = repository.saveAndFlush(evaluation(user()).exclusiveArea(new BigDecimal(area)).build());
        entityManager.clear();
        assertThat(repository.findById(saved.getId()).orElseThrow().getExclusiveArea())
                .isEqualByComparingTo(area);
    }

    @ParameterizedTest
    @ValueSource(strings = {"9.99", "150.01"})
    void rejectOutOfRangeAreaInEntityAndDatabase(String area) {
        User owner = user();
        assertThatThrownBy(() -> evaluation(owner).exclusiveArea(new BigDecimal(area)).build())
                .isInstanceOf(BusinessException.class);
        var saved = repository.saveAndFlush(evaluation(owner).build());
        assertThatThrownBy(() -> jdbc.update("UPDATE evaluations SET exclusive_area = ? WHERE id = ?",
                new BigDecimal(area), saved.getId())).isInstanceOf(DataIntegrityViolationException.class);
    }

    private User user() {
        var user = User.builder().nickname("평가테스트").provider(Provider.KAKAO)
                .providerUserId(UUID.randomUUID().toString()).build();
        entityManager.persist(user);
        return user;
    }

    private Evaluation.EvaluationBuilder evaluation(User user) {
        return Evaluation.builder().user(user).address("테스트 집 도로 2")
                .buildingManagementNo("2".repeat(25)).buildingType(BuildingType.VILLA)
                .deposit(1000).monthlyRent(60).exclusiveArea(new BigDecimal("24.50"))
                .workplaceAddress("테스트 회사 도로 1").workplaceBuildingManagementNo("1".repeat(25))
                .preset(Preset.CUSTOM).weightPrice((short) 40).weightCommute((short) 35).weightAmenity((short) 25)
                .amenities(List.of(AmenityType.MART));
    }
}
