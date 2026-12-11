package com.livehere.backend.global.common.enums;

import java.util.Arrays;
import java.util.List;
import java.util.stream.Stream;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CommonEnumTest {

    private final JsonMapper objectMapper = JsonMapper.builder().build();

    @ParameterizedTest
    @MethodSource("provideEnumContracts")
    void matchApiValues(Class<? extends Enum<?>> enumType, List<String> expectedValues) {
        assertThat(Arrays.stream(enumType.getEnumConstants()).map(Enum::name).toList())
                .containsExactlyElementsOf(expectedValues);
    }

    @ParameterizedTest
    @MethodSource("provideEnumValues")
    void serializeAndDeserializeUppercaseValues(Enum<?> value) {
        String json = objectMapper.writeValueAsString(value);

        assertThat(json).isEqualTo("\"" + value.name() + "\"");
        assertThat(objectMapper.readValue(json, value.getDeclaringClass())).isEqualTo(value);
    }

    @ParameterizedTest
    @MethodSource("provideInvalidValues")
    void rejectInvalidJsonValues(Class<? extends Enum<?>> enumType, String json) {
        assertThatThrownBy(() -> objectMapper.readValue(json, enumType))
                .isInstanceOf(JacksonException.class);
    }

    @ParameterizedTest
    @MethodSource("provideEnumContracts")
    void allowNullForOptionalFields(Class<? extends Enum<?>> enumType, List<String> expectedValues) {
        assertThat(objectMapper.readValue("null", enumType)).isNull();
    }

    private static Stream<Arguments> provideEnumContracts() {
        return Stream.of(
                Arguments.of(BuildingType.class, List.of("VILLA", "OFFICETEL", "APARTMENT")),
                Arguments.of(AmenityType.class, List.of("CONVENIENCE_STORE", "MART", "DAISO",
                        "HOSPITAL", "PHARMACY", "PARK", "GYM", "LIBRARY", "SUBWAY",
                        "BANK", "CAFE", "COIN_LAUNDRY", "BATHHOUSE", "BAKERY", "ANIMAL_HOSPITAL",
                        "SIDE_DISH", "PILATES", "STUDY_CAFE", "OLIVE_YOUNG", "BOOKSTORE", "POST_OFFICE")),
                Arguments.of(Verdict.class, List.of("GOOD", "MAYBE", "PASS")),
                Arguments.of(Preset.class, List.of("BALANCED", "VALUE", "COMMUTE", "LIFE", "CUSTOM")),
                Arguments.of(LocationSource.class, List.of("ADDRESS", "BUILDING", "PIN")),
                Arguments.of(Provider.class, List.of("KAKAO", "GOOGLE")));
    }

    private static Stream<Enum<?>> provideEnumValues() {
        return Stream.of(BuildingType.values(), AmenityType.values(),
                        Verdict.values(), Preset.values(), LocationSource.values(), Provider.values())
                .flatMap(Arrays::stream);
    }

    private static Stream<Arguments> provideInvalidValues() {
        return provideEnumContracts().flatMap(contract -> {
            Class<?> enumType = (Class<?>) contract.get()[0];
            String validValue = ((Enum<?>) enumType.getEnumConstants()[0]).name();
            return Stream.of("\"UNKNOWN\"", "\"" + validValue.toLowerCase(java.util.Locale.ROOT) + "\"",
                            "\" " + validValue + " \"", "0", "\"0\"")
                    .map(json -> Arguments.of(enumType, json));
        });
    }
}
