package com.wakacm.monitoring;

import com.wakacm.common.PageResponse;
import com.wakacm.configuration.WakacmProperties;
import com.wakacm.notification.MailService;
import com.wakacm.notification.NotificationService;
import com.wakacm.notification.NotificationType;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HexFormat;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;

/**
 * Journal des pannes : serveur, site et application mobile. Une même erreur (même empreinte) est comptée au lieu
 * d'être répétée. Le superadmin est prévenu par e-mail et dans ses notifications à la première apparition, quand une
 * panne marquée « résolue » revient, puis au plus une fois toutes les 6 heures tant qu'elle continue.
 *
 * <p>L'enregistrement ne doit jamais provoquer lui-même une panne : toute erreur ici est seulement écrite au journal.
 */
@Slf4j
@Service
public class ErrorEventService {
    static final Duration REMIND_EVERY = Duration.ofHours(6);
    /** Plafond d'e-mails par heure, toutes pannes confondues : une avalanche ne doit pas noyer la boîte. */
    static final int MAX_MAILS_PER_HOUR = 20;
    private static final Pattern NUMBERS = Pattern.compile("\\d+");
    private static final Pattern HEX = Pattern.compile("[0-9a-f]{8,}", Pattern.CASE_INSENSITIVE);

    private final JdbcTemplate jdbc;
    private final MailService mail;
    private final NotificationService notifications;
    private final WakacmProperties properties;
    private final List<String> extraRecipients;
    private final Deque<Instant> sentMails = new ArrayDeque<>();
    private final ExecutorService executor = Executors.newSingleThreadExecutor(r -> {
        Thread thread = new Thread(r, "pannes");
        thread.setDaemon(true);
        return thread;
    });

    public ErrorEventService(JdbcTemplate jdbc, MailService mail, NotificationService notifications,
                             WakacmProperties properties, @Value("${wakacm.alert-emails:}") List<String> extraRecipients) {
        this.jdbc = jdbc;
        this.mail = mail;
        this.notifications = notifications;
        this.properties = properties;
        this.extraRecipients = extraRecipients.stream().map(String::trim).filter(s -> !s.isEmpty()).toList();
    }

    /** Panne du serveur : enregistrée en arrière-plan pour ne pas ralentir la réponse d'erreur. */
    public void recordServer(Throwable error, String path, Long userId) {
        String kind = error.getClass().getName();
        String message = error.getMessage();
        String detail = stackOf(error);
        executor.execute(() -> record("SERVER", kind, message, detail, path, null, "Java " + Runtime.version(), userId));
    }

    public void recordClient(ErrorDtos.ClientError e, Long userId) {
        executor.execute(() -> record(e.source(), e.kind(), e.message(), e.detail(), e.path(), e.appVersion(),
                e.platform(), userId));
    }

    void record(String source, String kind, String message, String detail, String path, String version,
                String platform, Long userId) {
        try {
            Instant now = Instant.now();
            String fingerprint = fingerprint(source, kind, message, detail);
            Timestamp at = Timestamp.from(now);
            // Insertion ou comptage en une requête : deux pannes simultanées ne créent pas deux lignes.
            Row row = jdbc.queryForObject("""
                    INSERT INTO error_events (fingerprint, source, kind, message, detail, path, app_version, platform,
                                              last_user_id, occurrences, first_seen, last_seen)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
                    ON CONFLICT (fingerprint) DO UPDATE SET
                      occurrences = error_events.occurrences + 1, last_seen = EXCLUDED.last_seen,
                      message = EXCLUDED.message, detail = EXCLUDED.detail, path = EXCLUDED.path,
                      app_version = EXCLUDED.app_version, platform = EXCLUDED.platform,
                      last_user_id = EXCLUDED.last_user_id,
                      resolved_at = NULL, notified_at = CASE WHEN error_events.resolved_at IS NOT NULL THEN NULL
                                                             ELSE error_events.notified_at END
                    RETURNING id, occurrences, notified_at""",
                    (rs, n) -> new Row(rs.getLong(1), rs.getInt(2), rs.getTimestamp(3)),
                    fingerprint, source, cut(kind, 200), cut(message, 1000), cut(detail, 20000), cut(path, 300),
                    cut(version, 40), cut(platform, 160), userId, at, at);
            if (row.notifiedAt() == null || row.notifiedAt().toInstant().isBefore(now.minus(REMIND_EVERY))) {
                jdbc.update("UPDATE error_events SET notified_at = ? WHERE id = ?", at, row.id());
                alert(row, source, kind, message, path, version, platform, detail);
            }
        } catch (RuntimeException e) {
            log.error("Panne non enregistrée ({}) : {} {}", e.getClass().getSimpleName(), source, kind);
        }
    }

    private void alert(Row row, String source, String kind, String message, String path, String version,
                       String platform, String detail) {
        List<Recipient> admins = jdbc.query("""
                SELECT u.id, u.email FROM users u JOIN roles r ON r.id = u.role_id
                WHERE r.name = 'SUPER_ADMIN' AND u.enabled""", (rs, n) -> new Recipient(rs.getLong(1), rs.getString(2)));
        String subject = cut(label(source) + " · " + shortKind(kind) + (row.occurrences() > 1 ? " ×" + row.occurrences() : ""), 200);
        for (Recipient admin : admins) {
            notifications.notify(admin.id(), NotificationType.SYSTEM_ERROR, subject, cut(message, 500));
        }
        Set<String> to = new LinkedHashSet<>();
        admins.forEach(a -> to.add(a.email()));
        if (properties.superadmin() != null && properties.superadmin().email() != null
                && !properties.superadmin().email().isBlank()) {
            to.add(properties.superadmin().email());
        }
        to.addAll(extraRecipients);
        if (to.isEmpty() || !allowMail()) {
            return;
        }
        String link = properties.frontendUrl() + "/administration/pannes";
        String body = "Une panne vient de se produire sur MyWakaCM.\n\n"
                + "Origine       : " + label(source) + "\n"
                + "Erreur        : " + kind + "\n"
                + "Message       : " + (message == null ? "—" : message) + "\n"
                + "Écran / route : " + (path == null ? "—" : path) + "\n"
                + "Version       : " + (version == null ? "—" : version) + "\n"
                + "Appareil      : " + (platform == null ? "—" : platform) + "\n"
                + "Occurrences   : " + row.occurrences() + "\n\n"
                + "Cause (début de la pile d'appels) :\n" + head(detail, 25) + "\n\n"
                + "Voir et marquer comme résolue : " + link + "\n\n"
                + "Vous recevrez un rappel au plus toutes les 6 heures tant que cette panne continue.";
        mail.sendAlert(List.copyOf(to), "[MyWakaCM] Panne " + subject, body);
    }

    private synchronized boolean allowMail() {
        Instant hourAgo = Instant.now().minus(Duration.ofHours(1));
        while (!sentMails.isEmpty() && sentMails.peekFirst().isBefore(hourAgo)) {
            sentMails.removeFirst();
        }
        if (sentMails.size() >= MAX_MAILS_PER_HOUR) {
            return false;
        }
        sentMails.addLast(Instant.now());
        return true;
    }

    public PageResponse<ErrorDtos.ErrorDto> list(boolean resolved, int page, int size) {
        Pageable request = PageResponse.request(page, size);
        String where = resolved ? "resolved_at IS NOT NULL" : "resolved_at IS NULL";
        Long total = jdbc.queryForObject("SELECT count(*) FROM error_events WHERE " + where, Long.class);
        List<ErrorDtos.ErrorDto> items = jdbc.query("SELECT * FROM error_events WHERE " + where
                + " ORDER BY last_seen DESC LIMIT ? OFFSET ?", MAPPER, request.getPageSize(), request.getOffset());
        return PageResponse.of(new PageImpl<>(items, request, total == null ? 0 : total), dto -> dto);
    }

    public ErrorDtos.Summary summary() {
        Long open = jdbc.queryForObject("SELECT count(*) FROM error_events WHERE resolved_at IS NULL", Long.class);
        Long recent = jdbc.queryForObject("SELECT count(*) FROM error_events WHERE last_seen > ?", Long.class,
                Timestamp.from(Instant.now().minus(Duration.ofDays(1))));
        return new ErrorDtos.Summary(open == null ? 0 : open, recent == null ? 0 : recent);
    }

    /** @return false si la panne n'existe pas */
    public boolean resolve(long id, boolean resolved) {
        return jdbc.update("UPDATE error_events SET resolved_at = ? WHERE id = ?",
                resolved ? OffsetDateTime.now(ZoneOffset.UTC) : null, id) > 0;
    }

    /** Même erreur au même endroit : les nombres et identifiants variables (ids, adresses) sont ignorés. */
    static String fingerprint(String source, String kind, String message, String detail) {
        String firstFrames = head(detail, 4);
        String basis = source + "|" + kind + "|" + normalize(message) + "|" + normalize(firstFrames);
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(basis.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String normalize(String text) {
        if (text == null) {
            return "";
        }
        return NUMBERS.matcher(HEX.matcher(text).replaceAll("#")).replaceAll("#");
    }

    static String stackOf(Throwable error) {
        StringBuilder out = new StringBuilder();
        Throwable current = error;
        for (int depth = 0; current != null && depth < 4; depth++, current = current.getCause()) {
            if (depth > 0) {
                out.append("Caused by: ");
            }
            out.append(current).append('\n');
            StackTraceElement[] frames = current.getStackTrace();
            for (int i = 0; i < Math.min(frames.length, 30); i++) {
                out.append("    at ").append(frames[i]).append('\n');
            }
        }
        return out.toString();
    }

    private static String head(String text, int lines) {
        if (text == null) {
            return "—";
        }
        return String.join("\n", text.lines().limit(lines).toList());
    }

    private static String shortKind(String kind) {
        int dot = kind.lastIndexOf('.');
        return dot >= 0 && dot < kind.length() - 1 ? kind.substring(dot + 1) : kind;
    }

    private static String label(String source) {
        return switch (source) {
            case "WEB" -> "Site web";
            case "MOBILE" -> "Application mobile";
            default -> "Serveur";
        };
    }

    private static String cut(String text, int max) {
        return text == null ? null : text.length() <= max ? text : text.substring(0, max);
    }

    private static final RowMapper<ErrorDtos.ErrorDto> MAPPER = (rs, n) -> new ErrorDtos.ErrorDto(rs.getLong("id"),
            rs.getString("source"), rs.getString("kind"), rs.getString("message"), rs.getString("detail"),
            rs.getString("path"), rs.getString("app_version"), rs.getString("platform"), rs.getInt("occurrences"),
            rs.getTimestamp("first_seen").toInstant(), rs.getTimestamp("last_seen").toInstant(),
            rs.getTimestamp("resolved_at") != null);

    private record Row(long id, int occurrences, Timestamp notifiedAt) {}

    private record Recipient(long id, String email) {}

    @PreDestroy
    void shutdown() {
        executor.shutdown();
    }
}
