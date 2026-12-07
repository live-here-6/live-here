package com.livehere.backend.domain.evaluation.dto;

import org.springframework.stereotype.Component;
import org.springframework.validation.Errors;
import org.springframework.validation.Validator;

@Component
public class SavedEvaluationRequestValidator implements Validator {
    @Override
    public boolean supports(Class<?> type) {
        return SavedEvaluationRequest.class.isAssignableFrom(type);
    }

    @Override
    public void validate(Object target, Errors errors) {
        var request = (SavedEvaluationRequest) target;
        var weights = request.appliedWeights();
        if (weights == null) {
            return;
        }
        checkStep(weights.price(), "appliedWeights.price", errors);
        checkStep(weights.commute(), "appliedWeights.commute", errors);
        checkStep(weights.amenity(), "appliedWeights.amenity", errors);
        if (weights.price() != null && weights.commute() != null && weights.amenity() != null
                && weights.price() + weights.commute() + weights.amenity() != 100) {
            errors.rejectValue("appliedWeights", "evaluation.weights.sum", "비중의 합은 100이어야 합니다.");
        }
    }

    private void checkStep(Short value, String field, Errors errors) {
        if (value != null && value % 5 != 0) {
            errors.rejectValue(field, "evaluation.weights.step", "비중은 5의 배수여야 합니다.");
        }
    }
}
