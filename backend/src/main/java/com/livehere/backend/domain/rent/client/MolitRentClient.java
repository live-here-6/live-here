package com.livehere.backend.domain.rent.client;

import com.livehere.backend.domain.rent.entity.RentSourceType;
import java.io.StringReader;
import java.net.URI;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.UriComponentsBuilder;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.Node;
import org.w3c.dom.NodeList;
import org.xml.sax.InputSource;

/** 국토부 전월세 실거래 API 3종. 응답 item 하나를 태그명 → 값 Map으로 돌려준다. */
@Component
public class MolitRentClient {

    private static final String BASE_URL = "https://apis.data.go.kr/1613000";
    private static final int PAGE_SIZE = 1000;
    private static final long[] RETRY_DELAYS_MS = {1000, 2000, 4000};

    private final RestClient restClient;
    private final String apiKey;

    public MolitRentClient(RestClient.Builder builder, @Value("${app.rent.molit-api-key:}") String apiKey) {
        this.restClient = builder.build();
        this.apiKey = apiKey;
    }

    public List<Map<String, String>> fetch(RentSourceType type, String sggCode, YearMonth dealYm) {
        List<Map<String, String>> items = new ArrayList<>();
        for (int page = 1; ; page++) {
            Page result = parsePage(getWithRetry(type, sggCode, dealYm, page));
            items.addAll(result.items());
            if (result.items().isEmpty() || items.size() >= result.totalCount()) {
                // 덜 받은 채로 끝나면 기존 월 데이터를 일부로 바꾸지 않게 실패로 돌려 그 단위를 FAILED로 남긴다
                if (items.size() != result.totalCount()) {
                    throw new IllegalStateException("MOLIT 건수 불일치: totalCount=" + result.totalCount()
                            + " 받은 건수=" + items.size());
                }
                return items;
            }
        }
    }

    private String getWithRetry(RentSourceType type, String sggCode, YearMonth dealYm, int page) {
        String service = switch (type) {
            case APT -> "RTMSDataSvcAptRent";
            case OFFICETEL -> "RTMSDataSvcOffiRent";
            case ROW_HOUSE -> "RTMSDataSvcRHRent";
        };
        // 공공데이터포털 키에는 + / = 가 있어 값만 엄격하게 인코딩한다
        URI uri = UriComponentsBuilder.fromUriString(BASE_URL).pathSegment(service, "get" + service)
                .queryParam("serviceKey", "{key}").queryParam("LAWD_CD", "{sgg}").queryParam("DEAL_YMD", "{ym}")
                .queryParam("numOfRows", PAGE_SIZE).queryParam("pageNo", page)
                .encode().buildAndExpand(apiKey, sggCode, dealYm.format(DateTimeFormatter.ofPattern("yyyyMM")))
                .toUri();
        for (int attempt = 0; ; attempt++) {
            try {
                return restClient.get().uri(uri).retrieve().body(String.class);
            } catch (RestClientException e) {
                if (attempt == RETRY_DELAYS_MS.length) {
                    // 예외 메시지에 요청 URL(키 포함)이 들어가므로 원인 예외를 붙이지 않고 가린다
                    throw new IllegalStateException("MOLIT 호출 실패: " + e.getClass().getSimpleName()
                            + " " + hideKey(e.getMessage()));
                }
                sleep(RETRY_DELAYS_MS[attempt]);
            }
        }
    }

    record Page(List<Map<String, String>> items, int totalCount) {
    }

    static Page parsePage(String xml) {
        Document doc = parseXml(xml);
        String resultCode = text(doc, "resultCode");
        if (resultCode == null || !resultCode.matches("0+")) {
            throw new IllegalStateException("MOLIT 응답 오류: " + resultCode + " " + text(doc, "resultMsg"));
        }
        List<Map<String, String>> items = new ArrayList<>();
        NodeList nodes = doc.getElementsByTagName("item");
        for (int i = 0; i < nodes.getLength(); i++) {
            Map<String, String> item = new HashMap<>();
            for (Node child = nodes.item(i).getFirstChild(); child != null; child = child.getNextSibling()) {
                if (child instanceof Element element) {
                    item.put(element.getTagName(), element.getTextContent().trim());
                }
            }
            items.add(item);
        }
        String total = text(doc, "totalCount");
        return new Page(items, total == null ? items.size() : Integer.parseInt(total));
    }

    private static Document parseXml(String xml) {
        try {
            DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
            factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
            factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
            return factory.newDocumentBuilder().parse(new InputSource(new StringReader(xml == null ? "" : xml)));
        } catch (Exception e) {
            throw new IllegalStateException("MOLIT 응답이 XML이 아님", e);
        }
    }

    private static String text(Document doc, String tag) {
        NodeList nodes = doc.getElementsByTagName(tag);
        return nodes.getLength() == 0 ? null : nodes.item(0).getTextContent().trim();
    }

    String hideKey(String message) {
        if (message == null || apiKey.isEmpty()) {
            return message;
        }
        String encoded = UriComponentsBuilder.fromUriString("http://x").queryParam("k", "{k}").encode()
                .buildAndExpand(apiKey).toUri().getRawQuery().substring(2);
        return message.replace(encoded, "***").replace(apiKey, "***");
    }

    private static void sleep(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("MOLIT 재시도 중 중단됨");
        }
    }
}
