package com.livehere.backend.domain.rent.batch;

import java.io.IOException;
import java.nio.charset.Charset;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;

/** 지어낸 내비DB 파일. 실제 내비게이션용DB 데이터는 테스트에 넣지 않는다 (보안각서). */
final class FakeNaviDb {

    static final String SGG = "11000";
    static final String BJD = "1100010100";
    static final String UMD = "테스트동";

    private FakeNaviDb() {
    }

    /**
     * 지번 10: 건물 A, B (단지, 중심점 평균) / 지번 11: 건물 C (중심점 없음) / 지번 12: 내비DB에 없음.
     * 도로명 (110000000001, 5, 0) → 건물 A.
     */
    static NaviDb load(Path dir) throws IOException {
        write(dir.resolve(NaviDb.JIBUN_FILE), 20, List.of(
                jibun("10", "A", "110000000001", "5"),
                jibun("10", "B", "110000000001", "6"),
                jibun("11", "C", "110000000001", "7")));
        write(dir.resolve(NaviDb.BUILD_FILE), 33, List.of(
                build("A", "1000000", "2000000"),
                build("B", "1000200", "2000200"),
                build("C", "", "")));
        return NaviDb.load(dir);
    }

    private static String[] jibun(String mainNo, String buildingId, String roadCode, String roadMainNo) {
        String[] c = new String[20];
        c[0] = BJD;
        c[3] = UMD;
        c[5] = "0";
        c[6] = mainNo;
        c[7] = "0";
        c[8] = roadCode;
        c[10] = roadMainNo;
        c[11] = "0";
        c[18] = buildingId;
        return c;
    }

    private static String[] build(String buildingId, String x, String y) {
        String[] c = new String[33];
        c[0] = BJD;
        c[10] = buildingId;
        c[23] = x;
        c[24] = y;
        return c;
    }

    private static void write(Path file, int columns, List<String[]> rows) throws IOException {
        StringBuilder sb = new StringBuilder();
        for (String[] row : rows) {
            sb.append(String.join("|", Arrays.stream(row).map(v -> v == null ? "" : v).toList())).append('\n');
        }
        Files.write(file, sb.toString().getBytes(Charset.forName("MS949")));
    }
}
