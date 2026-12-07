package com.livehere.backend.domain.criteria.entity;

import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.global.common.SeoulDateTimeConverter;
import com.livehere.backend.global.common.enums.AmenityType;
import com.livehere.backend.global.common.enums.BuildingType;
import com.livehere.backend.global.common.enums.Preset;
import com.livehere.backend.global.exception.BusinessException;
import com.livehere.backend.global.exception.ErrorCode;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.MapsId;
import jakarta.persistence.OneToOne;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.ListIndexBase;
import org.hibernate.annotations.ListIndexJdbcTypeCode;
import org.hibernate.type.SqlTypes;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

@Entity
@Table(name = "user_criteria")
@EntityListeners(AuditingEntityListener.class)
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class UserCriteria {

    @Id
    private Long userId;

    @MapsId
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id")
    private User user;

    @Column(nullable = false, length = 255)
    private String workplaceAddress;

    @Column(length = 100)
    private String workplaceBuildingName;

    @Column(nullable = false, length = 25)
    private String workplaceBuildingManagementNo;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private BuildingType buildingType;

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
    @CollectionTable(name = "user_criteria_amenities", joinColumns = @JoinColumn(name = "user_id"))
    @OrderColumn(name = "priority", columnDefinition = "smallint")
    @ListIndexBase(1)
    @ListIndexJdbcTypeCode(SqlTypes.SMALLINT)
    @Enumerated(EnumType.STRING)
    @Column(name = "amenity_type", nullable = false, length = 20)
    @Getter(AccessLevel.NONE)
    private List<AmenityType> amenities = new ArrayList<>();

    @LastModifiedDate
    @Convert(converter = SeoulDateTimeConverter.class)
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(nullable = false)
    private LocalDateTime updatedAt;

    @Builder
    private UserCriteria(User user, String workplaceAddress, String workplaceBuildingName,
            String workplaceBuildingManagementNo, BuildingType buildingType, Preset preset,
            Short weightPrice, Short weightCommute, Short weightAmenity, List<AmenityType> amenities) {
        if (user == null) {
            throw new BusinessException(ErrorCode.INVALID_INPUT);
        }
        this.user = user;
        updateCriteria(workplaceAddress, workplaceBuildingName, workplaceBuildingManagementNo,
                buildingType, preset, weightPrice, weightCommute, weightAmenity, amenities);
    }

    public void updateCriteria(String workplaceAddress, String workplaceBuildingName,
            String workplaceBuildingManagementNo, BuildingType buildingType, Preset preset,
            Short weightPrice, Short weightCommute, Short weightAmenity, List<AmenityType> amenities) {
        if (workplaceAddress == null || workplaceAddress.isBlank() || workplaceAddress.length() > 255
                || workplaceBuildingManagementNo == null || !workplaceBuildingManagementNo.matches("[0-9]{25}")
                || (workplaceBuildingName != null && workplaceBuildingName.length() > 100)
                || buildingType == null || preset == null
                || !validWeight(weightPrice) || !validWeight(weightCommute) || !validWeight(weightAmenity)
                || weightPrice + weightCommute + weightAmenity != 100
                || amenities == null || amenities.size() > 3 || amenities.stream().anyMatch(java.util.Objects::isNull)
                || new HashSet<>(amenities).size() != amenities.size()
                || (amenities.isEmpty() && weightAmenity != 0)) {
            throw new BusinessException(ErrorCode.INVALID_INPUT);
        }
        this.workplaceAddress = workplaceAddress;
        this.workplaceBuildingName = workplaceBuildingName;
        this.workplaceBuildingManagementNo = workplaceBuildingManagementNo;
        this.buildingType = buildingType;
        this.preset = preset;
        this.weightPrice = weightPrice;
        this.weightCommute = weightCommute;
        this.weightAmenity = weightAmenity;
        this.amenities = new ArrayList<>(amenities);
        // 시설 순위만 바뀌어도 소유 Entity의 Auditing 갱신이 일어나도록 수정 시각을 표시한다.
        this.updatedAt = LocalDateTime.now(SeoulDateTimeConverter.SEOUL_ZONE);
    }

    public List<AmenityType> getAmenities() {
        return List.copyOf(amenities);
    }

    private static boolean validWeight(Short weight) {
        return weight != null && weight >= 0 && weight <= 100 && weight % 5 == 0;
    }
}
