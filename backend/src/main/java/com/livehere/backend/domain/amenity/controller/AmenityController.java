package com.livehere.backend.domain.amenity.controller;

import com.livehere.backend.domain.amenity.dto.AmenityResponse;
import com.livehere.backend.domain.amenity.dto.AmenityRequest;
import com.livehere.backend.domain.amenity.dto.AmenityRequestValidator;
import jakarta.validation.Valid;
import org.springframework.web.bind.WebDataBinder;
import org.springframework.web.bind.annotation.InitBinder;
import org.springframework.web.bind.annotation.ModelAttribute;
import com.livehere.backend.domain.amenity.service.AmenityService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/amenities")
@RequiredArgsConstructor
@Tag(name = "Amenity", description = "주변 편의시설 조회·점수")
public class AmenityController {
    private final AmenityService amenityService;

    private final AmenityRequestValidator validator;

    @InitBinder
    void initBinder(WebDataBinder binder) {
        binder.addValidators(validator);
    }

    @GetMapping
    @Operation(summary = "주변 편의시설 조회", description = "types는 우선순위순 최대 3개. 미선택 시 생략 가능. "
            + "도보 시간은 직선거리 × 1.3 ÷ 80의 추정값이며 실제 길찾기 결과가 아닙니다. 결과는 저장하지 않습니다.")
    public AmenityResponse amenities(@Valid @ModelAttribute AmenityRequest request) {
        return amenityService.evaluate(request.lat(), request.lng(),
                request.types() == null ? List.of() : request.types());
    }
}
