package com.livehere.backend.domain.rent.batch;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.Charset;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;
import java.util.function.BiConsumer;
import java.util.function.Consumer;
import org.locationtech.proj4j.CRSFactory;
import org.locationtech.proj4j.CoordinateTransform;
import org.locationtech.proj4j.CoordinateTransformFactory;
import org.locationtech.proj4j.ProjCoordinate;

/**
 * 행안부 내비게이션용DB(서울) 메모리 인덱스. 파일은 레포 밖에만 두고, 좌표는 로그나 화면에 내보내지 않는다 (보안각서).
 * 지번 → 건물관리번호 → 건물중심점(UTM-K). 한 지번에 건물이 여러 개면(아파트 단지) 중심점 평균.
 */
public final class NaviDb {

    public record ParcelKey(String bjdCode, boolean mountain, int mainNo, int subNo) {
    }

    // 도로명코드 12자리(시군구 5 + 도로명 7) + 건물본번, 부번
    public record RoadKey(String roadCode, int mainNo, int subNo) {
    }

    public record LatLng(double lat, double lng) {
    }

    static final String JIBUN_FILE = "match_jibun_seoul.txt";
    static final String BUILD_FILE = "match_build_seoul.txt";
    private static final Charset MS949 = Charset.forName("MS949");
    private static final CoordinateTransform UTMK_TO_WGS84 = new CoordinateTransformFactory().createTransform(
            new CRSFactory().createFromParameters("EPSG:5179",
                    "+proj=tmerc +lat_0=38 +lon_0=127.5 +k=0.9996 +x_0=1000000 +y_0=2000000"
                            + " +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs"),
            new CRSFactory().createFromParameters("EPSG:4326", "+proj=longlat +datum=WGS84 +no_defs"));

    private final Map<ParcelKey, List<String>> parcelBuildings = new HashMap<>();
    private final Map<RoadKey, List<String>> roadBuildings = new HashMap<>();
    private final Map<String, String> bjdCodes = new HashMap<>();
    private final Map<String, double[]> buildingCenters = new HashMap<>();
    private final Set<String> sggCodes = new TreeSet<>();

    private NaviDb() {
    }

    public static NaviDb load(Path dir) throws IOException {
        NaviDb db = new NaviDb();
        // 열 번호는 행안부 "내비게이션용DB 활용방법" 기준
        readRows(dir.resolve(JIBUN_FILE), c -> {
            String bjdCode = c[0];
            String buildingId = c[18];
            db.parcelBuildings.computeIfAbsent(new ParcelKey(bjdCode, "1".equals(c[5]),
                    Integer.parseInt(c[6]), Integer.parseInt(c[7])), k -> new ArrayList<>()).add(buildingId);
            db.roadBuildings.computeIfAbsent(new RoadKey(c[8], Integer.parseInt(c[10]), Integer.parseInt(c[11])),
                    k -> new ArrayList<>()).add(buildingId);
            db.bjdCodes.put(umdKey(bjdCode.substring(0, 5), c[3]), bjdCode);
            db.sggCodes.add(bjdCode.substring(0, 5));
        });
        readRows(dir.resolve(BUILD_FILE), c -> {
            // 중심점이 빈 건물은 건너뜀
            if (!c[23].isBlank() && !c[24].isBlank()) {
                db.buildingCenters.put(c[10], new double[] {Double.parseDouble(c[23]), Double.parseDouble(c[24])});
            }
        });
        return db;
    }

    public Optional<LatLng> parcelCoord(ParcelKey key) {
        return averageCenter(parcelBuildings.get(key));
    }

    public Optional<LatLng> roadCoord(RoadKey key) {
        return averageCenter(roadBuildings.get(key));
    }

    public Optional<String> bjdCode(String sggCode, String umdName) {
        return Optional.ofNullable(bjdCodes.get(umdKey(sggCode, umdName.trim())));
    }

    public Set<String> sggCodes() {
        return sggCodes;
    }

    /** 건물관리번호마다 중심점(WGS84). building_centers 적재용 */
    public void forEachBuildingCenter(BiConsumer<String, LatLng> action) {
        buildingCenters.forEach((id, c) -> action.accept(id, toWgs84(c[0], c[1])));
    }

    static LatLng toWgs84(double x, double y) {
        ProjCoordinate out = new ProjCoordinate();
        UTMK_TO_WGS84.transform(new ProjCoordinate(x, y), out);
        return new LatLng(out.y, out.x);
    }

    private Optional<LatLng> averageCenter(List<String> buildingIds) {
        if (buildingIds == null) {
            return Optional.empty();
        }
        double sumX = 0;
        double sumY = 0;
        int count = 0;
        for (String id : buildingIds) {
            double[] center = buildingCenters.get(id);
            if (center != null) {
                sumX += center[0];
                sumY += center[1];
                count++;
            }
        }
        return count == 0 ? Optional.empty() : Optional.of(toWgs84(sumX / count, sumY / count));
    }

    private static String umdKey(String sggCode, String umdName) {
        return sggCode + "|" + umdName;
    }

    private static void readRows(Path file, Consumer<String[]> row) throws IOException {
        // InputStreamReader는 깨진 바이트를 대체 문자로 바꿔 계속 읽는다
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(Files.newInputStream(file), MS949))) {
            String line;
            while ((line = reader.readLine()) != null) {
                if (!line.isBlank()) {
                    row.accept(line.split("\\|", -1));
                }
            }
        }
    }
}
