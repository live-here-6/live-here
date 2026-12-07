package com.livehere.backend.domain.amenity.client;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.livehere.backend.global.common.enums.AmenityType;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.HttpClientErrorException;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class KakaoAmenityClient {
    private final RestClient restClient;

    public KakaoAmenityClient(RestClient.Builder builder,
            @Value("${spring.security.oauth2.client.registration.kakao.client-id}") String restApiKey) {
        restClient = builder.baseUrl("https://dapi.kakao.com")
                .defaultHeader("Authorization", "KakaoAK " + restApiKey).build();
    }

    // #87과 동일하게 한도 초과만 미평가, 나머지 오류는 공통 500으로 전달한다.
    public Optional<Nearby> find(double lat, double lng, AmenityType type) {
        try {
            return Optional.of(lookup(lat, lng, type));
        } catch (HttpClientErrorException exception) {
            if (exception.getStatusCode().isSameCodeAs(HttpStatus.TOO_MANY_REQUESTS)) {
                return Optional.empty();
            }
            throw exception;
        }
    }

    private Nearby lookup(double lat, double lng, AmenityType type) {
        Place nearest = nearest(lat, lng, type);
        if (nearest == null) {
            return new Nearby(null, 0, null, null, null);
        }
        double placeLat = coordinate(nearest.y(), 90);
        double placeLng = coordinate(nearest.x(), 180);
        int count = type == AmenityType.LIBRARY
                ? libraryCount(lat, lng) : search(lat, lng, type, 500, 1).meta().totalCount();
        return new Nearby(distance(nearest, 1500), count, nearest.placeName(), placeLat, placeLng);
    }

    private Place nearest(double lat, double lng, AmenityType type) {
        for (int page = 1; page <= 45; page++) {
            Response response = search(lat, lng, type, 1500, page);
            // sort=distance여도 키워드 검색은 순서가 살짝 어긋날 때가 있어 페이지 안에서 가장 가까운 곳을 직접 고른다.
            Place nearest = null;
            for (Place place : response.documents()) {
                if (accept(type, place) && (nearest == null || distance(place, 1500) < distance(nearest, 1500))) {
                    nearest = place;
                }
            }
            if (nearest != null) {
                if (nearest.placeName() == null || nearest.placeName().isBlank()) {
                    throw malformed();
                }
                return nearest;
            }
            if (response.meta().isEnd()) {
                requireComplete(response);
                return null;
            }
        }
        throw malformed();
    }

    private int libraryCount(double lat, double lng) {
        Set<String> ids = new HashSet<>();
        for (int page = 1; page <= 45; page++) {
            Response response = search(lat, lng, AmenityType.LIBRARY, 500, page);
            requireComplete(response);
            for (Place place : response.documents()) {
                if (accept(AmenityType.LIBRARY, place)) {
                    ids.add(place.id());
                }
            }
            if (response.meta().isEnd()) {
                return ids.size();
            }
        }
        throw malformed();
    }

    private Response search(double lat, double lng, AmenityType type, int radius, int page) {
        String category = switch (type) {
            case CONVENIENCE_STORE -> "CS2";
            case MART -> "MT1";
            case HOSPITAL -> "HP8";
            case PHARMACY -> "PM9";
            case SUBWAY -> "SW8";
            default -> null;
        };
        String keyword = switch (type) {
            case DAISO -> "다이소";
            case GYM -> "헬스장";
            case PARK -> "공원";
            case LIBRARY -> "도서관";
            default -> null;
        };
        Response response = restClient.get().uri(uri -> {
            uri.path(category == null ? "/v2/local/search/keyword.json" : "/v2/local/search/category.json")
                    .queryParam("x", lng).queryParam("y", lat).queryParam("radius", radius)
                    .queryParam("sort", "distance").queryParam("size", 15).queryParam("page", page);
            return category == null ? uri.queryParam("query", keyword).build()
                    : uri.queryParam("category_group_code", category).build();
        }).retrieve().body(Response.class);
        if (response == null || response.meta() == null || response.documents() == null
                || response.meta().totalCount() == null || response.meta().totalCount() < 0
                || response.meta().pageableCount() == null || response.meta().pageableCount() < 0
                || response.meta().isEnd() == null
                || response.documents().isEmpty() && (response.meta().totalCount() != 0 || !response.meta().isEnd())) {
            throw malformed();
        }
        for (Place place : response.documents()) {
            if (place == null || place.id() == null || place.id().isBlank()
                    || type == AmenityType.LIBRARY && place.categoryName() == null) {
                throw malformed();
            }
            distance(place, radius);
        }
        if (response.meta().totalCount() < response.documents().size()) {
            throw malformed();
        }
        return response;
    }

    private static boolean accept(AmenityType type, Place place) {
        return type != AmenityType.LIBRARY || place.categoryName().contains("도서관");
    }

    private static double distance(Place place, int radius) {
        try {
            double value = Double.parseDouble(place.distance());
            if (!Double.isFinite(value) || value < 0 || value > radius) {
                throw malformed();
            }
            return value;
        } catch (NumberFormatException | NullPointerException exception) {
            throw malformed();
        }
    }

    private static double coordinate(String raw, double limit) {
        try {
            double value = Double.parseDouble(raw);
            if (!Double.isFinite(value) || Math.abs(value) > limit) {
                throw malformed();
            }
            return value;
        } catch (NumberFormatException | NullPointerException exception) {
            throw malformed();
        }
    }

    private static void requireComplete(Response response) {
        if (response.meta().totalCount() > response.meta().pageableCount()) {
            throw malformed();
        }
    }

    private static IllegalStateException malformed() {
        return new IllegalStateException("시설 검색 응답이 불완전합니다.");
    }

    // 장소명·좌표는 카카오 정책상 지도 표시용으로만 응답에 싣고 저장·로그하지 않는다.
    public record Nearby(Double nearestMeters, int countWithin500m, String placeName, Double lat, Double lng) {
    }

    record Response(Meta meta, List<Place> documents) {
    }

    record Meta(@JsonProperty("total_count") Integer totalCount,
            @JsonProperty("pageable_count") Integer pageableCount,
            @JsonProperty("is_end") Boolean isEnd) {
    }

    record Place(String id, String distance, @JsonProperty("category_name") String categoryName,
            @JsonProperty("place_name") String placeName, String x, String y) {
    }
}
