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

    // 카테고리 코드나 키워드로 찾고, filters가 있으면 업종 분류(category_name)에 그중 하나라도 든 곳만,
    // excludes 중 하나라도 업종 분류나 이름에 든 곳은 뺀다.
    private record Query(String category, String keyword, List<String> filters, List<String> excludes) {
        static Query category(String code) {
            return new Query(code, null, List.of(), List.of());
        }

        static Query keyword(String keyword, String... filters) {
            return new Query(null, keyword, List.of(filters), List.of());
        }

        boolean filtered() {
            return !filters.isEmpty() || !excludes.isEmpty();
        }
    }

    private static List<Query> queries(AmenityType type) {
        return switch (type) {
            case CONVENIENCE_STORE -> List.of(Query.category("CS2"));
            // 대형마트(MT1, 체인 대형슈퍼 포함)와 오아시스·생협 같은 유기농슈퍼 중 가까운 곳을 쓴다.
            // 업종이 그냥 "가정,생활 > 슈퍼마켓"뿐인 곳은 회사, 건물 안 매점, 과자 가게가 섞여 뺀다.
            case MART -> List.of(Query.category("MT1"), Query.keyword("슈퍼마켓", "대형슈퍼", "유기농슈퍼"));
            case HOSPITAL -> List.of(new Query("HP8", null, List.of(), List.of("동물병원")));
            case PHARMACY -> List.of(Query.category("PM9"));
            case SUBWAY -> List.of(Query.category("SW8"));
            case BANK -> List.of(Query.category("BK9"));
            case CAFE -> List.of(Query.category("CE7"));
            case DAISO -> List.of(Query.keyword("다이소"));
            case GYM -> List.of(Query.keyword("헬스장", "헬스클럽"));
            case PARK -> List.of(Query.keyword("공원", "공원"));
            case LIBRARY -> List.of(Query.keyword("도서관", "도서관"));
            case COIN_LAUNDRY -> List.of(Query.keyword("빨래방", "셀프빨래방"));
            case BATHHOUSE -> List.of(Query.keyword("목욕탕", "목욕탕,사우나"));
            case BAKERY -> List.of(Query.keyword("베이커리", "제과,베이커리"));
            case SIDE_DISH -> List.of(Query.keyword("반찬가게", "반찬가게"));
            case PILATES -> List.of(Query.keyword("필라테스", "필라테스"));
            case STUDY_CAFE -> List.of(Query.keyword("스터디카페", "스터디카페"));
            // 같은 이름의 안경점(하파크리스틴 올리브영점)은 드럭스토어 분류가 아니라 빠진다.
            case OLIVE_YOUNG -> List.of(Query.keyword("올리브영", "드럭스토어"));
            // "OO세무서점" 식당이나 작은도서관이 섞여 업종 분류가 서점인 곳만 남긴다.
            // 업종이 서점이어도 경마 예상지, 인쇄소, 신문 보급소는 이름으로 뺀다.
            case BOOKSTORE -> List.of(new Query(null, "서점", List.of("서점"),
                    List.of("예상지", "종합지", "경마", "인쇄", "출력", "복사", "제본", "총판", "독자센터")));
            // 우체국과 우편취급국은 둘 다 업종 분류가 "...과학기술정보통신부 > 우체국/우편취급국"이고, 우체국 ATM·카페는 아니다.
            case POST_OFFICE -> List.of(Query.keyword("우체국", "과학기술정보통신부"));
            // 병원 카테고리(HP8)는 사람 병원이 훨씬 많아 동물병원을 찾으려면 페이지를 많이 넘겨야 해서 키워드로 찾는다.
            case ANIMAL_HOSPITAL -> List.of(Query.keyword("동물병원", "동물병원"));
        };
    }

    private Nearby lookup(double lat, double lng, AmenityType type) {
        List<Query> queries = queries(type);
        Place nearest = null;
        for (Query query : queries) {
            Place candidate = nearest(lat, lng, query);
            if (candidate != null && (nearest == null || distance(candidate, 1500) < distance(nearest, 1500))) {
                nearest = candidate;
            }
        }
        if (nearest == null) {
            return new Nearby(null, 0, null, null, null, null, null, null);
        }
        double placeLat = coordinate(nearest.y(), 90);
        double placeLng = coordinate(nearest.x(), 180);
        // shortcut: 카테고리 검색 하나뿐이면 exclude(동물병원)를 거르지 않은 total_count를 쓴다. 개수는 참고용이라 점수에 안 들어간다.
        int count = queries.size() == 1 && queries.get(0).filters().isEmpty()
                ? search(lat, lng, queries.get(0), 500, 1).meta().totalCount() : filteredCount(lat, lng, queries);
        String address = nearest.roadAddressName() == null || nearest.roadAddressName().isBlank()
                ? blankToNull(nearest.addressName()) : nearest.roadAddressName();
        return new Nearby(distance(nearest, 1500), count, nearest.placeName(), placeLat, placeLng,
                shortCategory(nearest.categoryName()), address, kakaoPlaceUrl(nearest.placeUrl()));
    }

    private Place nearest(double lat, double lng, Query query) {
        for (int page = 1; page <= 45; page++) {
            Response response = search(lat, lng, query, 1500, page);
            // sort=distance여도 키워드 검색은 순서가 살짝 어긋날 때가 있어 페이지 안에서 가장 가까운 곳을 직접 고른다.
            Place nearest = null;
            for (Place place : response.documents()) {
                if (accept(query, place) && (nearest == null || distance(place, 1500) < distance(nearest, 1500))) {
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

    // 여러 검색에 같은 곳이 겹칠 수 있어(대형슈퍼 등) id로 한 번만 센다.
    // shortcut: 키워드 검색은 최대 45곳까지만 읽을 수 있어 빵집이 몰린 곳은 45곳 언저리에서 멈춘다. 개수를 화면에 보여 주게 되면 다시 본다.
    private int filteredCount(double lat, double lng, List<Query> queries) {
        Set<String> ids = new HashSet<>();
        for (Query query : queries) {
            for (int page = 1; page <= 45; page++) {
                Response response = search(lat, lng, query, 500, page);
                for (Place place : response.documents()) {
                    if (accept(query, place)) {
                        ids.add(place.id());
                    }
                }
                if (response.meta().isEnd()) {
                    break;
                }
            }
        }
        return ids.size();
    }

    private Response search(double lat, double lng, Query query, int radius, int page) {
        Response response = restClient.get().uri(uri -> {
            uri.path(query.category() == null ? "/v2/local/search/keyword.json" : "/v2/local/search/category.json")
                    .queryParam("x", lng).queryParam("y", lat).queryParam("radius", radius)
                    .queryParam("sort", "distance").queryParam("size", 15).queryParam("page", page);
            return query.category() == null ? uri.queryParam("query", query.keyword()).build()
                    : uri.queryParam("category_group_code", query.category()).build();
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
                    || query.filtered() && place.categoryName() == null) {
                throw malformed();
            }
            distance(place, radius);
        }
        if (response.meta().totalCount() < response.documents().size()) {
            throw malformed();
        }
        return response;
    }

    // 공원 키워드에는 "OO공원점" 카페, 병원 카테고리에는 동물병원, 슈퍼마켓 분류에는 아이스크림 할인점이 섞여 있다.
    private static boolean accept(Query query, Place place) {
        return (query.filters().isEmpty() || query.filters().stream().anyMatch(place.categoryName()::contains))
                && query.excludes().stream().noneMatch(word -> place.categoryName().contains(word)
                        || place.placeName() != null && place.placeName().contains(word));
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

    // "문화,예술 > 도서 > 서점"처럼 긴 분류에서 마지막 두 단계만 "도서 > 서점"으로 보여 준다. 단계 안 쉼표는 그대로 둔다.
    static String shortCategory(String categoryName) {
        if (categoryName == null || categoryName.isBlank()) {
            return null;
        }
        List<String> parts = java.util.Arrays.stream(categoryName.split(">")).map(String::trim)
                .filter(part -> !part.isEmpty()).toList();
        return parts.isEmpty() ? null : String.join(" > ", parts.subList(Math.max(0, parts.size() - 2), parts.size()));
    }

    // 화면이 새 창으로 여는 링크라 카카오 장소 페이지가 아니면 내보내지 않는다.
    static String kakaoPlaceUrl(String url) {
        return url != null && (url.startsWith("http://place.map.kakao.com/") || url.startsWith("https://place.map.kakao.com/"))
                ? url : null;
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }

    private static IllegalStateException malformed() {
        return new IllegalStateException("시설 검색 응답이 불완전합니다.");
    }

    // 장소명·좌표·업종·주소·링크는 카카오 정책상 지도 표시용으로만 응답에 싣고 저장·로그하지 않는다.
    public record Nearby(Double nearestMeters, int countWithin500m, String placeName, Double lat, Double lng,
            String categoryName, String address, String placeUrl) {
    }

    record Response(Meta meta, List<Place> documents) {
    }

    record Meta(@JsonProperty("total_count") Integer totalCount,
            @JsonProperty("pageable_count") Integer pageableCount,
            @JsonProperty("is_end") Boolean isEnd) {
    }

    record Place(String id, String distance, @JsonProperty("category_name") String categoryName,
            @JsonProperty("place_name") String placeName, String x, String y,
            @JsonProperty("place_url") String placeUrl,
            @JsonProperty("road_address_name") String roadAddressName,
            @JsonProperty("address_name") String addressName) {
    }
}
