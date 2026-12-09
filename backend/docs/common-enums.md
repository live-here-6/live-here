# 공통 Enum 사용 계약

관련 이슈: [#19](https://github.com/live-here-6/live-here/issues/19)

공통 패키지는 `com.livehere.backend.global.common.enums`이다. DTO, Entity, Service는 이 패키지의 타입을 함께 사용한다. 도메인마다 같은 Enum을 중복 정의하지 않는다.

| 타입 | API 값 |
| --- | --- |
| BuildingType | VILLA, OFFICETEL, APARTMENT |
| AmenityType | CONVENIENCE_STORE, MART, DAISO, HOSPITAL, PHARMACY, PARK, GYM, LIBRARY, SUBWAY, BANK, CAFE, COIN_LAUNDRY, BATHHOUSE, BAKERY, ANIMAL_HOSPITAL, SIDE_DISH, PILATES, STUDY_CAFE, OLIVE_YOUNG, BOOKSTORE, POST_OFFICE |
| Verdict | GOOD, MAYBE, PASS |
| Preset | BALANCED, VALUE, COMMUTE, LIFE, CUSTOM |
| LocationSource | ADDRESS, BUILDING, PIN |
| Provider | KAKAO, GOOGLE |

## API 입력과 출력

JSON은 Enum 이름과 일치하는 영문 대문자 문자열을 사용한다. 예: `{"buildingType":"VILLA","provider":"GOOGLE"}`. 한글 화면 표시는 프론트엔드에서 관리한다.

각 Enum의 `@JsonCreator`는 문자열을 `valueOf`로 변환한다. 잘못된 이름, 소문자, 앞뒤 공백, 숫자 순번 및 숫자 문자열은 허용하지 않는다. Jackson의 기본 숫자 순번 변환에 의존하지 않는다. 오류의 HTTP 응답 형식은 공통 예외 처리 이슈에서 제공한다.

선택 입력의 `null`은 허용한다. 필수 필드는 RequestDto의 해당 필드에 `@NotNull`을 지정하고 Controller에서 `@Valid`로 검증한다. Enum 자체가 입력의 필수 여부를 결정하지 않는다.

```java
public record ExampleRequestDto(@NotNull BuildingType buildingType) {
}
```

## Entity와 migration

Entity 필드에는 반드시 `@Enumerated(EnumType.STRING)`을 명시한다. 숫자 순번인 `ORDINAL`은 사용하지 않는다. 각 도메인 담당자가 Entity와 migration SQL을 함께 작성하며, DB 컬럼에는 위 문자열 값을 저장한다. 공통 Enum PR은 도메인 테이블이나 migration을 생성하지 않는다.

```java
@Enumerated(EnumType.STRING)
@Column(name = "building_type", nullable = false)
private BuildingType buildingType;
```

`ANY`, `CAFE`, `LAUNDROMAT`은 공통 값에 포함하지 않는다. `SourceType`, `ContractType`, `Scope`, `Confidence`, `AreaMatch`, `AmenityStatus`는 해당 도메인 내부에서 관리한다.

## 검증

`CommonEnumTest`는 7개 타입의 정확한 값 목록, 모든 값의 JSON 직렬화·역직렬화, 잘못된 값 및 숫자 순번 거부, 선택 필드의 `null`을 검증한다. PostgreSQL이나 실제 외부 API 없이 실행할 수 있다.

```powershell
cd backend
.\gradlew.bat test --tests '*CommonEnumTest' --no-daemon
```

기준: [백엔드 기능 분배](https://app.notion.com/p/42a827ee3708817a88f3dd384bf7c9eb), [API 명세](https://app.notion.com/p/4e1827ee37088253b596019b23d11675), [코드 컨벤션](https://app.notion.com/p/ee2827ee3708838d949e81ecf1475305).
