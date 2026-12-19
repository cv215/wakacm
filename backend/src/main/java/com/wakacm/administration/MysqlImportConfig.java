package com.wakacm.administration;

import javax.sql.DataSource;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.boot.autoconfigure.flyway.FlywayMigrationStrategy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Passage de MySQL à PostgreSQL : si WAKACM_IMPORT_MYSQL_URL est définie, les données MySQL sont copiées juste après
 * les migrations, avant que l'application ne serve la moindre requête. Retirez ces variables une fois l'import fait.
 */
@Configuration
@ConditionalOnExpression("'${WAKACM_IMPORT_MYSQL_URL:}' != ''")
class MysqlImportConfig {
    @Bean
    FlywayMigrationStrategy migrateThenImportMysql(DataSource dataSource,
                                                   @Value("${WAKACM_IMPORT_MYSQL_URL}") String url,
                                                   @Value("${WAKACM_IMPORT_MYSQL_USERNAME:}") String username,
                                                   @Value("${WAKACM_IMPORT_MYSQL_PASSWORD:}") String password) {
        return flyway -> {
            flyway.migrate();
            new MysqlImport(dataSource, url, username, password).run();
        };
    }
}
