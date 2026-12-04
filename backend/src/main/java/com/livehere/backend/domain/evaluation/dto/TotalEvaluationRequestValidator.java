package com.livehere.backend.domain.evaluation.dto;

import org.springframework.stereotype.Component;
import org.springframework.validation.Errors;
import org.springframework.validation.Validator;

@Component
public class TotalEvaluationRequestValidator implements Validator {
    @Override
    public boolean supports(Class<?> type) {
        return TotalEvaluationRequest.class.isAssignableFrom(type);
    }

    @Override
    public void validate(Object target, Errors errors) {
        TotalEvaluationRequest request = (TotalEvaluationRequest) target;
        if (request.lat() != null && (!Double.isFinite(request.lat()) || Math.abs(request.lat()) > 90)) {
            errors.rejectValue("lat", "evaluation.latitude", "위도를 확인해 주세요.");
        }
        if (request.lng() != null && (!Double.isFinite(request.lng()) || Math.abs(request.lng()) > 180)) {
            errors.rejectValue("lng", "evaluation.longitude", "경도를 확인해 주세요.");
        }
        if ((request.exclusiveArea() == null) == (request.areaBand() == null)) {
            errors.rejectValue("exclusiveArea", "evaluation.area", "전용면적과 면적 구간 중 하나만 입력해 주세요.");
            errors.rejectValue("areaBand", "evaluation.area", "전용면적과 면적 구간 중 하나만 입력해 주세요.");
        }
    }
}
