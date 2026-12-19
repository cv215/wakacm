package com.wakacm.administration;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import javax.sql.DataSource;
import lombok.extern.slf4j.Slf4j;

/**
 * Copie toutes les données de l'ancienne base MySQL dans la nouvelle base PostgreSQL, juste après les migrations.
 *
 * <ul>
 *   <li>MySQL n'est que lu (connexion en lecture seule) : il reste intact et sert de sauvegarde.</li>
 *   <li>Tout se fait dans une seule transaction PostgreSQL : à la moindre erreur, ou si le nombre de lignes d'une
 *       seule table diffère, rien n'est gardé et l'application refuse de démarrer.</li>
 *   <li>Ne s'exécute que si la base PostgreSQL n'a encore aucun compte : un redémarrage ne recopie rien.</li>
 * </ul>
 */
@Slf4j
public class MysqlImport {
    /** Ordre des clés étrangères : une table vient après celles qu'elle référence. */
    static final List<String> TABLES = List.of("roles", "permissions", "role_permissions", "users", "user_sessions",
            "password_reset_tokens", "regions", "departments", "subdivisions", "cities", "neighborhoods", "roads",
            "road_segments", "landmark_categories", "landmarks", "local_place_names", "trips", "trip_routes",
            "trip_route_points", "trip_events", "favorite_places", "offline_map_downloads", "reports", "report_photos",
            "report_validations", "road_conditions", "business_categories", "businesses", "business_photos",
            "business_reviews", "tourist_places", "trip_shares", "trip_share_access", "feature_flags",
            "feature_configurations", "feature_rollouts", "admin_logs", "application_settings", "notifications",
            "notification_preferences", "access_attempts", "stored_files");
    private static final Set<String> NOT_DATA = Set.of("flyway_schema_history", "spatial_ref_sys");
    /** Colonnes créées après l'abandon de MySQL : absentes de l'ancienne base, elles prennent leur valeur par défaut. */
    private static final Set<String> NEW_COLUMNS = Set.of("landmarks.photo_checked");
    private static final int BATCH = 500;

    private record Column(String name, String type) {}

    private final DataSource target;
    private final String url;
    private final String username;
    private final String password;

    public MysqlImport(DataSource target, String url, String username, String password) {
        this.target = target;
        this.url = url;
        this.username = username;
        this.password = password;
    }

    public void run() {
        try (Connection pg = target.getConnection()) {
            if (count(pg, "users") > 0) {
                log.info("Import MySQL ignoré : la base PostgreSQL contient déjà des comptes.");
                return;
            }
            checkTables(pg);
            log.warn("Import MySQL : copie de toutes les données vers PostgreSQL…");
            try (Connection my = DriverManager.getConnection(url, username, password)) {
                my.setReadOnly(true);
                // Une seule photo cohérente de MySQL, même si l'ancienne application écrit encore.
                my.setTransactionIsolation(Connection.TRANSACTION_REPEATABLE_READ);
                my.setAutoCommit(false);
                pg.setAutoCommit(false);
                try {
                    copyAll(my, pg);
                    pg.commit();
                } catch (SQLException | RuntimeException e) {
                    pg.rollback();
                    throw e;
                } finally {
                    my.rollback();
                }
            }
        } catch (SQLException e) {
            throw new IllegalStateException("Import MySQL échoué, rien n'a été copié : " + e.getMessage(), e);
        }
    }

    private void copyAll(Connection my, Connection pg) throws SQLException {
        try (Statement st = pg.createStatement()) {
            // Les données de référence créées par les migrations sont remplacées par celles de MySQL, avec leurs id.
            st.execute("TRUNCATE " + String.join(", ", TABLES) + " RESTART IDENTITY CASCADE");
        }
        Set<String> inMysql = mysqlTables(my);
        Map<String, Long> copied = new LinkedHashMap<>();
        for (String table : TABLES) {
            // Table créée après l'abandon de MySQL (stored_files) : rien à copier.
            copied.put(table, inMysql.contains(table) ? copy(my, pg, table) : 0L);
        }
        for (String table : TABLES) {
            long source = inMysql.contains(table) ? count(my, table) : 0;
            long done = count(pg, table);
            if (source != done || done != copied.get(table)) {
                throw new IllegalStateException("table " + table + " : " + source + " lignes dans MySQL, " + done
                        + " dans PostgreSQL");
            }
        }
        resetIdentities(pg);
        long total = copied.values().stream().mapToLong(Long::longValue).sum();
        log.warn("Import MySQL terminé : {} lignes copiées et vérifiées, table par table : {}", total, copied);
    }

    private long copy(Connection my, Connection pg, String table) throws SQLException {
        // Une colonne ajoutée après l'abandon de MySQL (photo_checked…) garde sa valeur par défaut.
        Set<String> inMysql = mysqlColumns(my, table);
        List<Column> columns = new ArrayList<>();
        for (Column c : columns(pg, table)) {
            if (inMysql.contains(c.name())) {
                columns.add(c);
            } else if (!NEW_COLUMNS.contains(table + "." + c.name())) {
                throw new IllegalStateException("colonne " + table + "." + c.name() + " absente de MySQL");
            }
        }
        List<String> read = new ArrayList<>();
        List<String> write = new ArrayList<>();
        for (Column c : columns) {
            boolean geometry = c.type().equals("USER-DEFINED");
            // Points et lignes : texte WKT, dans l'ordre longitude-latitude des deux côtés.
            read.add(geometry ? "ST_AsText(`" + c.name() + "`, 'axis-order=long-lat')" : "`" + c.name() + "`");
            write.add(geometry ? "ST_GeomFromText(?, 4326)" : "?");
        }
        String names = columns.stream().map(Column::name).reduce((a, b) -> a + ", " + b).orElseThrow();
        long rows = 0;
        try (Statement select = my.createStatement(ResultSet.TYPE_FORWARD_ONLY, ResultSet.CONCUR_READ_ONLY);
             PreparedStatement insert = pg.prepareStatement("INSERT INTO " + table + " (" + names + ") VALUES ("
                     + String.join(", ", write) + ")")) {
            select.setFetchSize(Integer.MIN_VALUE); // lecture en flux : une grande table ne charge pas la mémoire
            try (ResultSet rs = select.executeQuery("SELECT " + String.join(", ", read) + " FROM `" + table + "`")) {
                while (rs.next()) {
                    for (int i = 0; i < columns.size(); i++) {
                        insert.setObject(i + 1, value(rs, i + 1, columns.get(i).type()));
                    }
                    insert.addBatch();
                    if (++rows % BATCH == 0) {
                        insert.executeBatch();
                    }
                }
            }
            insert.executeBatch();
        }
        return rows;
    }

    private static Object value(ResultSet rs, int i, String type) throws SQLException {
        Object value = switch (type) {
            // DATETIME MySQL : heure UTC sans fuseau, relue telle quelle puis marquée UTC.
            case "timestamp with time zone" -> {
                LocalDateTime at = rs.getObject(i, LocalDateTime.class);
                yield at == null ? null : at.atOffset(ZoneOffset.UTC);
            }
            case "boolean" -> rs.getBoolean(i);
            default -> rs.getObject(i);
        };
        return rs.wasNull() ? null : value;
    }

    private static List<Column> columns(Connection pg, String table) throws SQLException {
        List<Column> columns = new ArrayList<>();
        try (PreparedStatement ps = pg.prepareStatement("""
                SELECT column_name, data_type FROM information_schema.columns
                WHERE table_schema = current_schema() AND table_name = ? AND is_generated = 'NEVER'
                ORDER BY ordinal_position""")) {
            ps.setString(1, table);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    columns.add(new Column(rs.getString(1), rs.getString(2)));
                }
            }
        }
        return columns;
    }

    private static Set<String> mysqlColumns(Connection my, String table) throws SQLException {
        Set<String> columns = new TreeSet<>();
        try (PreparedStatement ps = my.prepareStatement(
                "SELECT column_name FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ?")) {
            ps.setString(1, table);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    columns.add(rs.getString(1).toLowerCase());
                }
            }
        }
        return columns;
    }

    private static Set<String> mysqlTables(Connection my) throws SQLException {
        Set<String> tables = new TreeSet<>();
        try (Statement st = my.createStatement();
             ResultSet rs = st.executeQuery("SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE()")) {
            while (rs.next()) {
                tables.add(rs.getString(1).toLowerCase());
            }
        }
        return tables;
    }

    /** Une table oubliée dans {@link #TABLES} serait perdue : on refuse de commencer. */
    private static void checkTables(Connection pg) throws SQLException {
        Set<String> present = new TreeSet<>();
        try (Statement st = pg.createStatement();
             ResultSet rs = st.executeQuery("""
                     SELECT table_name FROM information_schema.tables
                     WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'""")) {
            while (rs.next()) {
                present.add(rs.getString(1));
            }
        }
        present.removeAll(NOT_DATA);
        if (!present.equals(new TreeSet<>(TABLES))) {
            Set<String> missing = new TreeSet<>(present);
            missing.removeAll(TABLES);
            throw new IllegalStateException("tables non prévues par l'import : " + missing);
        }
    }

    /** Les prochains id continuent après les plus grands id copiés. */
    private static void resetIdentities(Connection pg) throws SQLException {
        List<String> tables = new ArrayList<>();
        try (Statement st = pg.createStatement();
             ResultSet rs = st.executeQuery("""
                     SELECT table_name FROM information_schema.columns
                     WHERE table_schema = current_schema() AND column_name = 'id' AND is_identity = 'YES'""")) {
            while (rs.next()) {
                tables.add(rs.getString(1));
            }
        }
        try (Statement st = pg.createStatement()) {
            for (String table : tables) {
                st.execute("SELECT setval(pg_get_serial_sequence('" + table + "', 'id'), "
                        + "COALESCE((SELECT MAX(id) FROM " + table + "), 0) + 1, false)");
            }
        }
    }

    private static long count(Connection connection, String table) throws SQLException {
        try (Statement st = connection.createStatement();
             ResultSet rs = st.executeQuery("SELECT COUNT(*) FROM " + table)) {
            rs.next();
            return rs.getLong(1);
        }
    }
}
