package com.livehere.backend.domain.amenity.dto;

import java.util.HashSet;
import java.util.Objects;
import org.springframework.stereotype.Component;
import org.springframework.validation.Errors;
import org.springframework.validation.Validator;

@Component
public class AmenityRequestValidator implements Validator {
    @Override
    public boolean supports(Class<?> type) {
        return AmenityRequest.class.isAssignableFrom(type);
    }

    @Override
    public void validate(Object target, Errors errors) {
        AmenityRequest request = (AmenityRequest) target;
        if (request.lat() == null || !Double.isFinite(request.lat()) || Math.abs(request.lat()) > 90) {
            errors.rejectValue("lat", "amenity.latitude", "위도를 확인해 주세요.");
        }
        if (request.lng() == null || !Double.isFinite(request.lng()) || Math.abs(request.lng()) > 180) {
            errors.rejectValue("lng", "amenity.longitude", "경도를 확인해 주세요.");
        }
        if (request.types() != null && (request.types().size() > 3
                || request.types().stream().anyMatch(Objects::isNull)
                || new HashSet<>(request.types()).size() != request.types().size())) {
            errors.rejectValue("types", "amenity.types", "시설은 중복 없이 최대 3개 선택해 주세요.");
        }
    }
}
