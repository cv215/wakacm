package com.wakacm.announcement;

import com.wakacm.administration.AdminLogService;
import com.wakacm.common.FileStorage;
import com.wakacm.exception.BusinessException;
import com.wakacm.featuremanagement.FeatureCode;
import com.wakacm.featuremanagement.FeatureService;
import com.wakacm.notification.NotificationService;
import com.wakacm.notification.NotificationType;
import com.wakacm.security.AppPrincipal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.Resource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

/**
 * Annonce des nouvelles fonctionnalités. L'administration rédige l'avantage et le mode d'emploi (FR/EN) et peut
 * joindre une vidéo. Dès que la fonctionnalité est active (tout de suite, ou à l'heure programmée), chaque personne qui
 * y a accès reçoit une notification et voit l'annonce à l'ouverture de l'application, jusqu'à ce qu'elle la ferme.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AnnouncementService {
    /** Une annonce plus ancienne ne s'ouvre plus d'elle-même ; elle reste lisible depuis sa notification. */
    static final Duration SHOWN_FOR = Duration.ofDays(30);

    private final FeatureAnnouncementRepository announcements;
    private final FeatureService features;
    private final NotificationService notifications;
    private final FileStorage storage;
    private final AdminLogService adminLog;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate transactions;

    @Transactional(readOnly = true)
    public List<AnnouncementDtos.Admin> listForAdmin() {
        return announcements.findAllByOrderByIdAsc().stream().map(this::toAdmin).toList();
    }

    @Transactional
    public AnnouncementDtos.Admin save(AppPrincipal actor, FeatureCode code, AnnouncementDtos.Edit edit) {
        if (code.paid()) {
            // Cahier des charges 22.1 : les annonces payantes ne visent que les comptes Business, qui n'existent pas
            // encore ; aucune annonce de fonction payante ne part donc vers les utilisateurs ordinaires.
            throw BusinessException.conflict("ANNOUNCEMENT_BUSINESS_ONLY");
        }
        FeatureAnnouncement a = announcements.findByFeatureCode(code).orElseGet(() -> {
            FeatureAnnouncement created = new FeatureAnnouncement();
            created.setFeatureCode(code);
            return created;
        });
        a.setTitleFr(edit.titleFr().trim());
        a.setTitleEn(edit.titleEn().trim());
        a.setBenefitFr(edit.benefitFr().trim());
        a.setBenefitEn(edit.benefitEn().trim());
        a.setHowToFr(edit.howToFr().trim());
        a.setHowToEn(edit.howToEn().trim());
        touch(a, actor);
        announcements.save(a);
        adminLog.record(actor, "ANNOUNCEMENT_SAVED", code.name(), a.getTitleFr());
        return toAdmin(a);
    }

    @Transactional
    public AnnouncementDtos.Admin video(AppPrincipal actor, FeatureCode code, MultipartFile file) {
        FeatureAnnouncement a = load(code);
        String[] stored = storage.storeVideo(file);
        eraseVideo(a);
        a.setVideoFile(stored[0]);
        a.setVideoType(stored[1]);
        touch(a, actor);
        adminLog.record(actor, "ANNOUNCEMENT_VIDEO", code.name(), stored[1] + " " + file.getSize() + " o");
        return toAdmin(a);
    }

    @Transactional
    public AnnouncementDtos.Admin removeVideo(AppPrincipal actor, FeatureCode code) {
        FeatureAnnouncement a = load(code);
        eraseVideo(a);
        touch(a, actor);
        adminLog.record(actor, "ANNOUNCEMENT_VIDEO_REMOVED", code.name(), null);
        return toAdmin(a);
    }

    /** Publication demandée : immédiate si la fonctionnalité est déjà active, sinon dès son activation. */
    @Transactional
    public AnnouncementDtos.Admin publish(AppPrincipal actor, FeatureCode code) {
        FeatureAnnouncement a = load(code);
        a.setReady(true);
        touch(a, actor);
        adminLog.record(actor, "ANNOUNCEMENT_READY", code.name(), a.getTitleFr());
        if (a.getPublishedAt() == null && features.isLive(code)) {
            publishNow(a);
        }
        return toAdmin(a);
    }

    @Transactional
    public void delete(AppPrincipal actor, FeatureCode code) {
        FeatureAnnouncement a = load(code);
        eraseVideo(a);
        announcements.delete(a);
        adminLog.record(actor, "ANNOUNCEMENT_DELETED", code.name(), a.getTitleFr());
    }

    /** Activation d'une fonctionnalité dans l'administration : son annonce part aussitôt. */
    @TransactionalEventListener
    public void onFeatureChanged(FeatureService.FeatureChanged event) {
        features.refresh();
        publishDue();
    }

    /** Fonctionnalité programmée : l'annonce part à l'heure prévue (vérifié chaque minute). */
    @Scheduled(fixedDelay = 60_000, initialDelay = 30_000)
    public void publishDue() {
        // Nouvelle transaction : appelé aussi juste après l'enregistrement d'une autre.
        TransactionTemplate own = new TransactionTemplate(transactions.getTransactionManager());
        own.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        own.executeWithoutResult(status -> announcements.findByReadyTrueAndPublishedAtIsNull().stream()
                .filter(a -> features.isLive(a.getFeatureCode()))
                .forEach(this::publishNow));
    }

    private void publishNow(FeatureAnnouncement a) {
        a.setPublishedAt(Instant.now());
        announcements.save(a);
        int sent = 0;
        for (Recipient r : recipients()) {
            if (features.isActive(a.getFeatureCode(), r.principal())) {
                notifications.notify(r.id(), NotificationType.FEATURE_ANNOUNCED, a.title(r.language()),
                        clip(a.benefit(r.language())));
                sent++;
            }
        }
        log.info("Annonce de {} publiée : {} notification(s).", a.getFeatureCode(), sent);
    }

    /** Annonces publiées récemment, pour une fonctionnalité accessible, que la personne n'a pas encore fermées. */
    @Transactional(readOnly = true)
    public List<AnnouncementDtos.View> pending(AppPrincipal me) {
        Set<Long> seen = Set.copyOf(jdbc.queryForList(
                "SELECT announcement_id FROM announcement_views WHERE user_id = ?", Long.class, me.id()));
        return announcements.findByPublishedAtAfterOrderByPublishedAtAsc(Instant.now().minus(SHOWN_FOR)).stream()
                .filter(a -> !seen.contains(a.getId()) && features.isActive(a.getFeatureCode(), me))
                .map(this::toView).toList();
    }

    /** Annonces récentes déjà vues ou non, la plus récente d'abord : la notification « Voir » rouvre la bonne. */
    @Transactional(readOnly = true)
    public List<AnnouncementDtos.View> recent(AppPrincipal me) {
        List<AnnouncementDtos.View> list = new java.util.ArrayList<>(
                announcements.findByPublishedAtAfterOrderByPublishedAtAsc(Instant.now().minus(SHOWN_FOR)).stream()
                        .filter(a -> features.isActive(a.getFeatureCode(), me)).map(this::toView).toList());
        java.util.Collections.reverse(list);
        return list;
    }

    @Transactional(readOnly = true)
    public AnnouncementDtos.View get(AppPrincipal me, Long id) {
        return toView(visible(me, id));
    }

    @Transactional
    public void seen(AppPrincipal me, Long id) {
        visible(me, id);
        jdbc.update("INSERT INTO announcement_views (announcement_id, user_id) VALUES (?, ?) ON CONFLICT DO NOTHING",
                id, me.id());
    }

    @Transactional(readOnly = true)
    public Video video(AppPrincipal me, Long id) {
        FeatureAnnouncement a = staff(me) ? announcements.findById(id)
                .orElseThrow(() -> BusinessException.notFound("ANNOUNCEMENT_NOT_FOUND")) : visible(me, id);
        if (a.getVideoFile() == null) {
            throw BusinessException.notFound("VIDEO_NOT_FOUND");
        }
        return new Video(storage.load(a.getVideoFile()), a.getVideoType());
    }

    public record Video(Resource content, String type) {}

    private record Recipient(Long id, String language, AppPrincipal principal) {}

    private List<Recipient> recipients() {
        return jdbc.query("""
                SELECT u.id, u.language, r.name FROM users u JOIN roles r ON r.id = u.role_id WHERE u.enabled""",
                (rs, n) -> new Recipient(rs.getLong(1), rs.getString(2),
                        new AppPrincipal(rs.getLong(1), null, rs.getString(3), Set.of(), null, false)));
    }

    private FeatureAnnouncement visible(AppPrincipal me, Long id) {
        return announcements.findById(id)
                .filter(a -> a.getPublishedAt() != null && features.isActive(a.getFeatureCode(), me))
                .orElseThrow(() -> BusinessException.notFound("ANNOUNCEMENT_NOT_FOUND"));
    }

    private static boolean staff(AppPrincipal me) {
        return me.permissions().contains("ANNOUNCEMENTS_MANAGE") || me.permissions().contains("FEATURES_MANAGE");
    }

    private FeatureAnnouncement load(FeatureCode code) {
        return announcements.findByFeatureCode(code)
                .orElseThrow(() -> BusinessException.notFound("ANNOUNCEMENT_NOT_FOUND"));
    }

    private void eraseVideo(FeatureAnnouncement a) {
        if (a.getVideoFile() != null) {
            storage.delete(a.getVideoFile());
            a.setVideoFile(null);
            a.setVideoType(null);
        }
    }

    private static void touch(FeatureAnnouncement a, AppPrincipal actor) {
        a.setUpdatedAt(Instant.now());
        a.setUpdatedBy(actor.id());
    }

    private static String clip(String text) {
        return text.length() > 500 ? text.substring(0, 499) + "…" : text;
    }

    private AnnouncementDtos.Admin toAdmin(FeatureAnnouncement a) {
        Long views = a.getId() == null ? 0L : jdbc.queryForObject(
                "SELECT COUNT(*) FROM announcement_views WHERE announcement_id = ?", Long.class, a.getId());
        return new AnnouncementDtos.Admin(a.getId(), a.getFeatureCode(), a.getTitleFr(), a.getTitleEn(),
                a.getBenefitFr(), a.getBenefitEn(), a.getHowToFr(), a.getHowToEn(), a.getVideoFile() != null,
                a.getVideoType(), a.isReady(), a.getPublishedAt(), a.getUpdatedAt(), views == null ? 0 : views);
    }

    private AnnouncementDtos.View toView(FeatureAnnouncement a) {
        return new AnnouncementDtos.View(a.getId(), a.getFeatureCode(), a.getTitleFr(), a.getTitleEn(),
                a.getBenefitFr(), a.getBenefitEn(), a.getHowToFr(), a.getHowToEn(), a.getVideoFile() != null,
                a.getPublishedAt());
    }
}
