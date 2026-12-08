package com.livehere.backend.domain.evaluation.dto;

import com.livehere.backend.domain.criteria.dto.CriteriaRequest;
import com.livehere.backend.global.common.enums.Preset;
import jakarta.validation.Valid;
import com.livehere.backend.global.common.enums.AreaBand;
import com.livehere.backend.global.common.enums.BuildingType;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;

@Schema(description = "행안부에서 선택한 집 입력. 좌표·점수는 받거나 저장하지 않음")
public record SavedEvaluationRequest(
        @NotBlank @Size(max = 255) String address,
        @Size(max = 100) String buildingName,
        @NotNull @Pattern(regexp = "[0-9]{25}") String bdMgtSn,
        @NotNull BuildingType buildingType,
        @NotNull @Min(0) Integer deposit,
        @NotNull @Min(0) Integer monthlyRent,
        @DecimalMin("10") @DecimalMax("85") @Digits(integer = 2, fraction = 2) BigDecimal exclusiveArea,
        AreaBand areaBand,
        @NotNull @Valid
        @Schema(description = "저장할 결과에 적용한 원래 비중. 각 0~100·5의 배수·합 100. null 항목 제외 후 재가중한 비율은 보내지 않음", requiredMode = Schema.RequiredMode.REQUIRED)
        CriteriaRequest.Weights appliedWeights,
        @NotNull
        @Schema(description = "결과 화면에 적용한 프리셋. 슬라이더 직접 조절 시 CUSTOM. 내 기준은 변경하지 않음", requiredMode = Schema.RequiredMode.REQUIRED)
        Preset appliedPreset) {
    public SavedEvaluationRequest {
        address = address == null ? null : address.strip();
        buildingName = buildingName == null || buildingName.isBlank() ? null : buildingName.strip();
        exclusiveArea = exclusiveArea == null ? null : exclusiveArea.stripTrailingZeros();
    }

    @AssertTrue(message = "전용면적과 면적 구간 중 하나만 입력해 주세요.")
    @Schema(hidden = true)
    public boolean isAreaSelectionValid() {
        return (exclusiveArea == null) != (areaBand == null);
    }

    // 둘 다 0이면 환산 월세가 0원이라 가격 비교가 의미 없다 (#180)
    @AssertTrue(message = "보증금이나 월세 중 하나는 넣어 주세요.")
    @Schema(hidden = true)
    public boolean isRentPresent() {
        return deposit == null || monthlyRent == null || deposit > 0 || monthlyRent > 0;
    }
}
