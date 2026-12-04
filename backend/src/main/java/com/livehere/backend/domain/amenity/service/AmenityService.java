package com.livehere.backend.domain.amenity.service;

import com.livehere.backend.domain.amenity.client.KakaoAmenityClient;
import com.livehere.backend.domain.amenity.dto.AmenityResponse;
import com.livehere.backend.domain.amenity.dto.AmenityResponse.Item;
import com.livehere.backend.domain.amenity.dto.AmenityResponse.Status;
import com.livehere.backend.domain.score.ScoreCalculator;
import com.livehere.backend.global.common.enums.AmenityType;
import com.livehere.backend.global.exception.BusinessException;
import com.livehere.backend.global.exception.ErrorCode;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class AmenityService {
    private final KakaoAmenityClient client;

    public AmenityResponse evaluate(double lat, double lng, List<AmenityType> types) {
        if (!Double.isFinite(lat) || !Double.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180
                || types == null || types.size() > 3 || types.stream().anyMatch(Objects::isNull)
                || new HashSet<>(types).size() != types.size()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT);
        }
        List<Item> items = new ArrayList<>();
        for (AmenityType type : types) {
            var lookup = client.find(lat, lng, type);
            if (lookup.isEmpty()) {
                // 일부 시설만으로 재계산하지 않고 생활 항목 전체를 총평가에서 제외한다.
                return new AmenityResponse(null, null, null, null);
            }
            KakaoAmenityClient.Nearby nearby = lookup.orElseThrow();
            Integer minutes = nearby.nearestMeters() == null ? null : ScoreCalculator.walkMinutes(nearby.nearestMeters());
            Status status = minutes == null || minutes > 15 ? Status.FAR
                    : minutes <= 10 ? Status.SATISFIED : Status.A_BIT_FAR;
            items.add(new Item(items.size() + 1, type, minutes, status, nearby.countWithin500m(),
                    ScoreCalculator.facilityScore(minutes), nearby.placeName(), nearby.lat(), nearby.lng()));
        }
        Integer score = items.isEmpty() ? null : ScoreCalculator.amenityScore(items.stream().map(Item::score).toList());
        return new AmenityResponse(score, (int) items.stream().filter(item -> item.status() == Status.SATISFIED).count(),
                items.size(), List.copyOf(items));
    }
}
