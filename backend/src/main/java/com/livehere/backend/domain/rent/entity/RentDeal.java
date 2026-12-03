package com.livehere.backend.domain.rent.entity;

import com.livehere.backend.global.common.BaseCreatedEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDate;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** 국토부 전월세 실거래 한 건. 거래 ID가 없어 (종류, 구, 월) 단위로 지우고 다시 넣는다. */
@Entity
@Table(name = "rent_deals")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class RentDeal extends BaseCreatedEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private RentSourceType sourceType;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(nullable = false, length = 5)
    private String sggCode;

    // umdNm → 법정동코드를 못 찾으면 null
    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(length = 10)
    private String bjdCode;

    @Column(nullable = false, length = 40)
    private String umdName;

    @Column(length = 20)
    private String jibun;

    // 반경 비교는 네이티브 쿼리라 연관관계 없이 id만 둔다. 좌표가 없으면 null
    private Long parcelCoordId;

    @Column(length = 100)
    private String buildingName;

    @Column(precision = 7, scale = 2)
    private BigDecimal exclusiveArea;

    private Integer floor;

    private Integer buildYear;

    @Column(nullable = false)
    private LocalDate dealDate;

    // 만원
    @Column(nullable = false)
    private Integer deposit;

    // 만원, 전세는 0
    @Column(nullable = false)
    private Integer monthlyRent;

    @Column(length = 10)
    private String contractType;

    @Column(length = 30)
    private String contractTerm;

    @Builder
    private RentDeal(RentSourceType sourceType, String sggCode, String bjdCode, String umdName,
            String jibun, Long parcelCoordId, String buildingName, BigDecimal exclusiveArea,
            Integer floor, Integer buildYear, LocalDate dealDate, Integer deposit,
            Integer monthlyRent, String contractType, String contractTerm) {
        this.sourceType = sourceType;
        this.sggCode = sggCode;
        this.bjdCode = bjdCode;
        this.umdName = umdName;
        this.jibun = jibun;
        this.parcelCoordId = parcelCoordId;
        this.buildingName = buildingName;
        this.exclusiveArea = exclusiveArea;
        this.floor = floor;
        this.buildYear = buildYear;
        this.dealDate = dealDate;
        this.deposit = deposit;
        this.monthlyRent = monthlyRent;
        this.contractType = contractType;
        this.contractTerm = contractTerm;
    }
}
