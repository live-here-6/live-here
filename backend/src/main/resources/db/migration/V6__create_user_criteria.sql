CREATE TABLE user_criteria (
    user_id bigint PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    workplace_address varchar(255) NOT NULL,
    workplace_building_name varchar(100),
    workplace_building_management_no varchar(25) NOT NULL,
    building_type varchar(10) NOT NULL,
    preset varchar(10) NOT NULL,
    weight_price smallint NOT NULL,
    weight_commute smallint NOT NULL,
    weight_amenity smallint NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT ck_user_criteria_address CHECK (length(trim(workplace_address)) > 0),
    CONSTRAINT ck_user_criteria_building_no CHECK (workplace_building_management_no ~ '^[0-9]{25}$'),
    CONSTRAINT ck_user_criteria_building_type CHECK (building_type IN ('VILLA', 'OFFICETEL', 'APARTMENT')),
    CONSTRAINT ck_user_criteria_preset CHECK (preset IN ('BALANCED', 'VALUE', 'COMMUTE', 'LIFE', 'CUSTOM')),
    CONSTRAINT ck_user_criteria_weights CHECK (
        weight_price BETWEEN 0 AND 100 AND weight_price % 5 = 0
        AND weight_commute BETWEEN 0 AND 100 AND weight_commute % 5 = 0
        AND weight_amenity BETWEEN 0 AND 100 AND weight_amenity % 5 = 0
        AND weight_price + weight_commute + weight_amenity = 100
    )
);

CREATE TABLE user_criteria_amenities (
    user_id bigint NOT NULL REFERENCES user_criteria (user_id) ON DELETE CASCADE,
    priority smallint NOT NULL CHECK (priority BETWEEN 1 AND 3),
    amenity_type varchar(20) NOT NULL,
    PRIMARY KEY (user_id, priority),
    CONSTRAINT uk_user_criteria_amenities UNIQUE (user_id, amenity_type) DEFERRABLE INITIALLY DEFERRED,
    CONSTRAINT ck_user_criteria_amenity_type CHECK (amenity_type IN (
        'CONVENIENCE_STORE', 'MART', 'DAISO', 'HOSPITAL', 'PHARMACY', 'PARK', 'GYM', 'LIBRARY', 'SUBWAY'
    ))
);
