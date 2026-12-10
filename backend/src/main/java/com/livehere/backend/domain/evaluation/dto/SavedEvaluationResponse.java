package com.livehere.backend.domain.evaluation.dto;

import com.livehere.backend.domain.criteria.dto.CriteriaResponse;
import com.livehere.backend.domain.evaluation.entity.Evaluation;
import com.livehere.backend.global.common.enums.AmenityType;
import com.livehere.backend.global.common.enums.Preset;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDateTime;
import java.math.BigDecimal;
import com.livehere.backend.global.common.enums.BuildingType;
import java.util.List;
import java.util.UUID;

@Schema(description = "저장 입력과 저장 당시 기준 사본. 평가 결과·좌표 없음")
public record SavedEvaluationResponse(UUID id, LocalDateTime createdAt, String nickname,
        House house, SavedCriteria criteria) {
    public record SavedCriteria(CriteriaResponse.Workplace workplace, Preset preset,
            CriteriaResponse.Weights weights, List<AmenityType> amenities) {
    }

    public static SavedEvaluationResponse from(Evaluation value) {
        return new SavedEvaluationResponse(value.getPublicId(), value.getCreatedAt(), value.getNickname(),
                new House(value.getAddress(), value.getBuildingName(),
                        value.getBuildingManagementNo(), value.getBuildingType(), value.getDeposit(),
                        value.getMonthlyRent(), value.getExclusiveArea()),
                new SavedCriteria(new CriteriaResponse.Workplace(value.getWorkplaceAddress(),
                        value.getWorkplaceBuildingName(), value.getWorkplaceBuildingManagementNo()),
                        value.getPreset(), new CriteriaResponse.Weights(value.getWeightPrice(),
                        value.getWeightCommute(), value.getWeightAmenity()), value.getAmenities()));
    }

    public record House(String address, String buildingName, String bdMgtSn, BuildingType buildingType,
            Integer deposit, Integer monthlyRent, BigDecimal exclusiveArea) {
        public House {
            exclusiveArea = exclusiveArea == null ? null : exclusiveArea.stripTrailingZeros();
        }

        public static House from(SavedEvaluationRequest request) {
            return new House(request.address(), request.buildingName(), request.bdMgtSn(), request.buildingType(),
                    request.deposit(), request.monthlyRent(), request.exclusiveArea());
        }
    }

    public Summary summary() {
        return new Summary(id, createdAt, house, nickname, criteria);
    }

    // 목록에서 같은 집을 여러 번 저장했을 때 중요도(프리셋)와 회사로 구분하려고 기준 사본도 함께 내려준다.
    // 시설은 배치 조회(default_batch_fetch_size)라 100개여도 쿼리가 늘지 않는다
    public record Summary(UUID id, LocalDateTime createdAt, House house, String nickname,
            SavedCriteria criteria) {
    }

    public record Page(List<Summary> items, int page, int size, long totalElements, int totalPages) {
    }
}
