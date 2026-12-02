package com.livehere.backend.global.common;

import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.UUID;
import org.springframework.boot.test.util.TestPropertyValues;
import org.springframework.context.ApplicationContextInitializer;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.event.ContextClosedEvent;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ScriptUtils;

class AuditingDatabaseInitializer
        implements ApplicationContextInitializer<ConfigurableApplicationContext> {

    @Override
    public void initialize(ConfigurableApplicationContext context) {
        var environment = context.getEnvironment();
        String url = environment.getRequiredProperty("spring.datasource.url");
        String username = environment.getRequiredProperty("spring.datasource.username");
        String password = environment.getRequiredProperty("spring.datasource.password");
        String schema = "auditing_test_" + UUID.randomUUID().toString().replace("-", "");

        try (var connection = DriverManager.getConnection(url, username, password);
                var statement = connection.createStatement()) {
            statement.execute("CREATE SCHEMA " + schema);
            connection.setSchema(schema);
            ScriptUtils.executeSqlScript(connection, new ClassPathResource("db/auditing/schema.sql"));
        } catch (SQLException exception) {
            throw new IllegalStateException("Auditing test schema initialization failed", exception);
        }

        TestPropertyValues.of(
                "spring.datasource.hikari.schema=" + schema,
                "spring.jpa.properties.hibernate.default_schema=" + schema
        ).applyTo(context);

        context.addApplicationListener(event -> {
            if (event instanceof ContextClosedEvent closed && closed.getApplicationContext() == context) {
                try (var connection = DriverManager.getConnection(url, username, password);
                        var statement = connection.createStatement()) {
                    statement.execute("DROP SCHEMA " + schema + " CASCADE");
                } catch (SQLException exception) {
                    throw new IllegalStateException("Auditing test schema cleanup failed", exception);
                }
            }
        });
    }
}
