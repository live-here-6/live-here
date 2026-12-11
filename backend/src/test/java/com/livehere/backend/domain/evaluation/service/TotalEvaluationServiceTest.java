package com.livehere.backend.domain.evaluation.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.livehere.backend.domain.amenity.dto.AmenityResponse;
import com.livehere.backend.domain.amenity.service.AmenityService;
import com.livehere.backend.domain.commute.service.Commute;
import com.livehere.backend.domain.commute.service.CommuteService;
import com.livehere.backend.domain.criteria.dto.CriteriaResponse.Weights;
import com.livehere.backend.domain.criteria.service.UserCriteriaService;
import com.livehere.backend.domain.evaluation.dto.TotalEvaluationRequest;
import com.livehere.backend.domain.rent.service.PriceEvaluation;
import com.livehere.backend.domain.rent.service.PriceEvaluationService;
import com.livehere.backend.global.common.enums.AmenityType;
import com.livehere.backend.global.common.enums.BuildingType;
import com.livehere.backend.global.exception.BusinessException;
import com.livehere.backend.global.exception.ErrorCode;
import java.math.BigDecimal;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class TotalEvaluationServiceTest {
    private static final TotalEvaluationRequest REQUEST =
            new TotalEvaluationRequest(37.5, 127.0, null, BuildingType.OFFICETEL, 1000, 52, new BigDecimal("24"));
    private static final List<AmenityType> TYPES = List.of(AmenityType.GYM);
    private static final Weights WEIGHTS = new Weights((short) 40, (short) 30, (short) 30);

    private final PriceEvaluationService price = mock(PriceEvaluationService.class);
    private final CommuteService commute = mock(CommuteService.class);
    private final AmenityService amenity = mock(AmenityService.class);
    private final TotalEvaluationService service =
            new TotalEvaluationService(mock(UserCriteriaService.class), price, commute, amenity);

    @BeforeEach
    void priceScore() {
        var result = mock(PriceEvaluation.class);
        when(result.priceScore()).thenReturn(80);
        when(price.evaluate(any())).thenReturn(result);
    }

    @Test
    void commuteAndAmenityRunConcurrently() {
        // 둘이 동시에 들어와야 모두 풀린다. 순차 호출이면 먼저 부른 쪽이 1초 기다린 뒤 실패한다
        var bothStarted = new CountDownLatch(2);
        when(commute.evaluate(anyDouble(), anyDouble(), anyString())).thenAnswer(invocation -> {
            bothStarted.countDown();
            assertThat(bothStarted.await(1, TimeUnit.SECONDS)).isTrue();
            return new Commute(25, 4, 0, 95);
        });
        when(amenity.evaluate(anyDouble(), anyDouble(), anyList())).thenAnswer(invocation -> {
            bothStarted.countDown();
            assertThat(bothStarted.await(1, TimeUnit.SECONDS)).isTrue();
            return new AmenityResponse(60, 1, 1, List.of());
        });

        var result = service.evaluate(REQUEST, "판교역로 235", TYPES, WEIGHTS);

        assertThat(result.commute().commuteScore()).isEqualTo(95);
        assertThat(result.amenity().amenityScore()).isEqualTo(60);
        assertThat(result.totalScore()).isNotNull();
    }

    @Test
    void commuteErrorIsThrownUnwrapped() {
        when(commute.evaluate(anyDouble(), anyDouble(), anyString()))
                .thenThrow(new BusinessException(ErrorCode.INVALID_INPUT));
        when(amenity.evaluate(anyDouble(), anyDouble(), anyList())).thenReturn(new AmenityResponse(60, 1, 1, List.of()));

        assertThatThrownBy(() -> service.evaluate(REQUEST, "판교역로 235", TYPES, WEIGHTS))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void priceErrorStopsBeforeKakaoCalls() {
        when(price.evaluate(any())).thenThrow(new BusinessException(ErrorCode.INVALID_INPUT));

        assertThatThrownBy(() -> service.evaluate(REQUEST, "판교역로 235", TYPES, WEIGHTS))
                .isInstanceOf(BusinessException.class);
        verifyNoInteractions(commute, amenity);
    }
}
