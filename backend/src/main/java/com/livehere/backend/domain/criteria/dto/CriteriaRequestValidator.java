package com.livehere.backend.domain.criteria.dto;

import java.util.HashSet;
import org.springframework.stereotype.Component;
import org.springframework.validation.Errors;
import org.springframework.validation.Validator;

/** 엔티티의 복합 입력 규칙을 HTTP 필드 오류로도 전달한다. 엔티티 검증은 그대로 유지한다. */
@Component
public class CriteriaRequestValidator implements Validator {

    @Override
    public boolean supports(Class<?> clazz) {
        return CriteriaRequest.class.isAssignableFrom(clazz);
    }

    @Override
    public void validate(Object target, Errors errors) {
        CriteriaRequest request = (CriteriaRequest) target;
        CriteriaRequest.Weights weights = request.weights();
        if (weights != null) {
            checkMultiple(weights.price(), "weights.price", errors);
            checkMultiple(weights.commute(), "weights.commute", errors);
            checkMultiple(weights.amenity(), "weights.amenity", errors);
            if (weights.price() != null && weights.commute() != null && weights.amenity() != null
                    && weights.price() + weights.commute() + weights.amenity() != 100) {
                errors.rejectValue("weights", "criteria.weights.sum", "비중의 합은 100이어야 합니다.");
            }
        }
        if (request.amenities() != null) {
            if (new HashSet<>(request.amenities()).size() != request.amenities().size()) {
                errors.rejectValue("amenities", "criteria.amenities.duplicate", "시설은 중복할 수 없습니다.");
            }
            if (request.amenities().isEmpty() && weights != null
                    && weights.amenity() != null && weights.amenity() != 0) {
                errors.rejectValue("weights.amenity", "criteria.amenities.empty", "시설 미선택 시 생활 비중은 0이어야 합니다.");
            }
        }
    }

    private static void checkMultiple(Short value, String field, Errors errors) {
        if (value != null && value % 5 != 0) {
            errors.rejectValue(field, "criteria.weights.step", "비중은 5의 배수여야 합니다.");
        }
    }
}
