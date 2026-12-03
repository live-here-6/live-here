package com.livehere.backend.domain.rent.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.livehere.backend.domain.rent.entity.ParcelCoord;
import com.livehere.backend.domain.rent.entity.ParcelMatchStatus;
import com.livehere.backend.domain.rent.entity.RentDeal;
import com.livehere.backend.domain.rent.entity.RentLoadRun;
import com.livehere.backend.domain.rent.entity.RentLoadStatus;
import com.livehere.backend.domain.rent.entity.RentSourceType;
import com.livehere.backend.global.config.JpaAuditingConfig;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestConstructor;

// 좌표, 지번은 모두 지어낸 값. 내비게이션용DB 데이터는 테스트에 넣지 않는다 (보안각서)
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(JpaAuditingConfig.class)
@TestConstructor(autowireMode = TestConstructor.AutowireMode.ALL)
class RentRepositoryTest {

    private final ParcelCoordRepository parcelCoordRepository;
    private final RentDealRepository rentDealRepository;
    private final RentLoadRunRepository rentLoadRunRepository;
    private final EntityManager entityManager;
    private final JdbcTemplate jdbcTemplate;

    RentRepositoryTest(ParcelCoordRepository parcelCoordRepository, RentDealRepository rentDealRepository,
            RentLoadRunRepository rentLoadRunRepository, EntityManager entityManager, JdbcTemplate jdbcTemplate) {
        this.parcelCoordRepository = parcelCoordRepository;
        this.rentDealRepository = rentDealRepository;
        this.rentLoadRunRepository = rentLoadRunRepository;
        this.entityManager = entityManager;
        this.jdbcTemplate = jdbcTemplate;
    }

    @Test
    void saveParcelAndDealThenReadBack() {
        var parcel = parcelCoordRepository.saveAndFlush(parcel(10, 37.0, 127.0));
        var deal = rentDealRepository.saveAndFlush(RentDeal.builder()
                .sourceType(RentSourceType.ROW_HOUSE).sggCode("11000").bjdCode("1100010100")
                .umdName("테스트동").jibun("10").parcelCoordId(parcel.getId())
                .buildingName("테스트빌라").exclusiveArea(new BigDecimal("24.15")).floor(3).buildYear(2010)
                .dealDate(LocalDate.of(2026, 10, 5)).deposit(1000).monthlyRent(55)
                .contractType("신규").contractTerm("26.10~28.10").build());
        entityManager.clear();

        var foundParcel = parcelCoordRepository.findById(parcel.getId()).orElseThrow();
        var foundDeal = rentDealRepository.findById(deal.getId()).orElseThrow();

        assertThat(foundParcel.getMatchStatus()).isEqualTo(ParcelMatchStatus.MATCHED);
        assertThat(foundParcel.getBjdCode()).isEqualTo("1100010100");
        assertThat(foundParcel.getSource()).isEqualTo(ParcelCoord.SOURCE_JUSO_NAVI);
        assertThat(foundParcel.getCreatedAt()).isNotNull();
        assertThat(foundDeal.getParcelCoordId()).isEqualTo(parcel.getId());
        assertThat(foundDeal.getSourceType()).isEqualTo(RentSourceType.ROW_HOUSE);
        assertThat(foundDeal.getExclusiveArea()).isEqualByComparingTo("24.15");
        assertThat(foundDeal.getDeposit()).isEqualTo(1000);
        assertThat(foundDeal.getMonthlyRent()).isEqualTo(55);
        assertThat(foundDeal.getDealDate()).isEqualTo(LocalDate.of(2026, 10, 5));
    }

    @Test
    void parcelWithoutCoordinatesIsNotFound() {
        var saved = parcelCoordRepository.saveAndFlush(parcel(11, null, null));

        assertThat(saved.getMatchStatus()).isEqualTo(ParcelMatchStatus.NOT_FOUND);
    }

    @Test
    void rejectDuplicateParcel() {
        parcelCoordRepository.saveAndFlush(parcel(12, 37.0, 127.0));

        assertThatThrownBy(() -> parcelCoordRepository.saveAndFlush(parcel(12, null, null)))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void rejectMatchedParcelWithoutCoordinatesInDatabase() {
        assertThatThrownBy(() -> jdbcTemplate.update("""
                INSERT INTO parcel_coords (bjd_code, main_no, match_status, source, source_ym, created_at)
                VALUES ('1100010100', 13, 'MATCHED', 'JUSO_NAVI', '202610', CURRENT_TIMESTAMP)
                """))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @ParameterizedTest
    @CsvSource({"APT, -1", "DETACHED, 0"})
    void rejectNegativeMoneyOrDetachedTypeInDatabase(String sourceType, int deposit) {
        assertThatThrownBy(() -> insertDeal(sourceType, deposit))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void rejectSecondRunForSameLoadUnit() {
        rentLoadRunRepository.saveAndFlush(run(RentLoadStatus.FAILED));

        assertThatThrownBy(() -> rentLoadRunRepository.saveAndFlush(run(RentLoadStatus.SUCCESS)))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    private ParcelCoord parcel(int mainNo, Double lat, Double lng) {
        return ParcelCoord.builder().bjdCode("1100010100").mountain(false).mainNo(mainNo).subNo(0)
                .lat(lat).lng(lng).sourceYm("202610").build();
    }

    private RentLoadRun run(RentLoadStatus status) {
        return RentLoadRun.builder().sourceType(RentSourceType.APT).sggCode("11000").dealYm("202610")
                .status(status).fetchedCount(10).matchedCount(9).build();
    }

    private void insertDeal(String sourceType, int deposit) {
        jdbcTemplate.update("""
                INSERT INTO rent_deals (source_type, sgg_code, umd_name, deal_date, deposit, monthly_rent, created_at)
                VALUES (?, '11000', '테스트동', DATE '2026-10-05', ?, 0, CURRENT_TIMESTAMP)
                """, sourceType, deposit);
    }
}
