package com.livehere.backend.domain.evaluation.entity;

import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.global.common.BaseCreatedEntity;
import com.livehere.backend.global.common.enums.AmenityType;
import com.livehere.backend.global.common.enums.AreaBand;
import com.livehere.backend.global.common.enums.BuildingType;
import com.livehere.backend.global.common.enums.Preset;
import com.livehere.backend.global.exception.BusinessException;
import com.livehere.backend.global.exception.ErrorCode;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.ListIndexBase;
import org.hibernate.annotations.ListIndexJdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** 저장한 집의 사용자 입력 사본. 외부 API 응답과 평가 결과를 포함하지 않는다. */
@Entity
@Table(name = "evaluations")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Evaluation extends BaseCreatedEntity {

    @Column(length = 20)
    private String nickname;

    public void updateNickname(String nickname) {
        String normalized = nickname == null || nickname.strip().isEmpty() ? null : nickname.strip();
        if (normalized != null && normalized.length() > 20) {
            throw new BusinessException(ErrorCode.INVALID_INPUT);
        }
        this.nickname = normalized;
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, updatable = false)
    private UUID publicId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(nullable = false, length = 255)
    private String address;

    @Column(length = 100)
    private String buildingName;

    @Column(nullable = false, length = 25)
    private String buildingManagementNo;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private BuildingType buildingType;

    @Column(nullable = false)
    private Integer deposit;

    @Column(nullable = false)
    private Integer monthlyRent;

    @Column(precision = 5, scale = 2)
    private BigDecimal exclusiveArea;

    @Enumerated(EnumType.STRING)
    @Column(length = 10)
    private AreaBand areaBand;

    @Column(nullable = false, length = 255)
    private String workplaceAddress;

    @Column(length = 100)
    private String workplaceBuildingName;

    @Column(nullable = false, length = 25)
    private String workplaceBuildingManagementNo;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Preset preset;

    @Column(nullable = false)
    private Short weightPrice;

    @Column(nullable = false)
    private Short weightCommute;

    @Column(nullable = false)
    private Short weightAmenity;

    @ElementCollection
    @CollectionTable(name = "evaluation_amenities", joinColumns = @JoinColumn(name = "evaluation_id"))
    @OrderColumn(name = "priority", columnDefinition = "smallint")
    @ListIndexBase(1)
    @ListIndexJdbcTypeCode(SqlTypes.SMALLINT)
    @Enumerated(EnumType.STRING)
    @Column(name = "amenity_type", nullable = false, length = 20)
    @Getter(AccessLevel.NONE)
    private List<AmenityType> amenities = new ArrayList<>();

    @Builder
    private Evaluation(User user, String address, String buildingName, String buildingManagementNo,
            BuildingType buildingType, Integer deposit, Integer monthlyRent, BigDecimal exclusiveArea,
            AreaBand areaBand, String workplaceAddress, String workplaceBuildingName,
            String workplaceBuildingManagementNo, Preset preset, Short weightPrice, Short weightCommute,
            Short weightAmenity, List<AmenityType> amenities) {
        if (user == null || !validAddress(address) || !validAddress(workplaceAddress)
                || !validName(buildingName) || !validName(workplaceBuildingName)
                || !validBuildingNo(buildingManagementNo)
                || !validBuildingNo(workplaceBuildingManagementNo)
                || buildingType == null || preset == null || deposit == null || deposit < 0
                || monthlyRent == null || monthlyRent < 0 || (exclusiveArea == null) == (areaBand == null)
                || (exclusiveArea != null && (exclusiveArea.compareTo(new BigDecimal("10")) < 0
                    || exclusiveArea.compareTo(new BigDecimal("85")) > 0
                    || exclusiveArea.stripTrailingZeros().scale() > 2))
                || !validWeight(weightPrice) || !validWeight(weightCommute) || !validWeight(weightAmenity)
                || weightPrice + weightCommute + weightAmenity != 100
                || amenities == null || amenities.size() > 3 || amenities.stream().anyMatch(Objects::isNull)
                || new HashSet<>(amenities).size() != amenities.size()
                || (amenities.isEmpty() && weightAmenity != 0)) {
            throw new BusinessException(ErrorCode.INVALID_INPUT);
        }
        this.publicId = UUID.randomUUID();
        this.user = user;
        this.address = address;
        this.buildingName = buildingName;
        this.buildingManagementNo = buildingManagementNo;
        this.buildingType = buildingType;
        this.deposit = deposit;
        this.monthlyRent = monthlyRent;
        this.exclusiveArea = exclusiveArea;
        this.areaBand = areaBand;
        this.workplaceAddress = workplaceAddress;
        this.workplaceBuildingName = workplaceBuildingName;
        this.workplaceBuildingManagementNo = workplaceBuildingManagementNo;
        this.preset = preset;
        this.weightPrice = weightPrice;
        this.weightCommute = weightCommute;
        this.weightAmenity = weightAmenity;
        this.amenities = new ArrayList<>(amenities);
    }

    public List<AmenityType> getAmenities() {
        return List.copyOf(amenities);
    }

    private static boolean validAddress(String value) {
        return value != null && !value.isBlank() && value.length() <= 255;
    }

    private static boolean validName(String value) {
        return value == null || value.length() <= 100;
    }

    private static boolean validBuildingNo(String value) {
        return value != null && value.matches("[0-9]{25}");
    }

    private static boolean validWeight(Short value) {
        return value != null && value >= 0 && value <= 100 && value % 5 == 0;
    }
}
