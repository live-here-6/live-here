package com.livehere.backend.domain.neighborhood.station;

/** 두 점 사이 직선거리 (haversine, 미터). 시세 비교 SQL과 같은 지구 반지름을 쓴다 */
public final class Geo {

    private static final double EARTH_RADIUS_METERS = 6_371_000;

    private Geo() {
    }

    public static double meters(double lat1, double lng1, double lat2, double lng2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double a = Math.pow(Math.sin(dLat / 2), 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2)) * Math.pow(Math.sin(dLng / 2), 2);
        return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(a));
    }
}
