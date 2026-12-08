package com.livehere.backend.domain.evaluation.dto;

import com.livehere.backend.global.common.enums.AreaBand;
import com.livehere.backend.global.common.enums.BuildingType;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.math.BigDecimal;
import io.swagger.v3.oas.annotations.media.Schema;

public record TotalEvaluationRequest(
        @Schema(description = "사용자가 선택한 집 위도. 외부 조회에 사용", example = "37.5665", minimum = "-90", maximum = "90")
        @NotNull Double lat,
        @Schema(description = "사용자가 선택한 집 경도. 내비DB 좌표와 구분", example = "126.978", minimum = "-180", maximum = "180")
        @NotNull Double lng,
        @Schema(description = "선택 건물관리번호 25자리. 생략 가능", example = "1111111111111111111111111")
        @Pattern(regexp = "[0-9]{25}") String bdMgtSn,
        @Schema(description = "평가할 집 유형", example = "OFFICETEL")
        @NotNull BuildingType buildingType,
        @Schema(description = "보증금, 만 원 단위 정수", example = "1000")
        @NotNull @Min(0) Integer deposit,
        @Schema(description = "월세, 만 원 단위 정수", example = "52")
        @NotNull @Min(0) Integer monthlyRent,
        @Schema(description = "전용면적 제곱미터. areaBand와 정확히 하나만 지정", example = "24")
        @DecimalMin("10") @DecimalMax("85") BigDecimal exclusiveArea,
        @Schema(description = "전용면적을 모를 때 사용. exclusiveArea와 동시 지정 불가", example = "MEDIUM")
        AreaBand areaBand) {

    // 둘 다 0이면 환산 월세가 0원이라 가격 비교가 의미 없다 (#180). null은 @NotNull이 따로 알린다
    @AssertTrue(message = "보증금이나 월세 중 하나는 넣어 주세요.")
    @Schema(hidden = true)
    public boolean isRentPresent() {
        return deposit == null || monthlyRent == null || deposit > 0 || monthlyRent > 0;
    }
}
