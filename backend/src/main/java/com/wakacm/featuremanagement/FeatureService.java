package com.wakacm.featuremanagement;

import com.wakacm.administration.AdminLogService;
import com.wakacm.exception.BusinessException;
import com.wakacm.security.AppPrincipal;
import java.time.Instant;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

@Service
@RequiredArgsConstructor
public class FeatureService {
    /** Une fonctionnalité vient d'être activée, coupée ou programmée (annoncée après l'enregistrement). */
    public record FeatureChanged(FeatureCode code) {}

    /** État d'une fonctionnalité, gardé en mémoire : il est consulté à presque chaque requête. */
    record Flag(FeatureState state, int percentage, Instant startsAt, Instant endsAt, Map<String, Integer> config,
                FeatureDelivery delivery) {}

    private record Snapshot(Map<FeatureCode, Flag> flags, long expiresAt) {}

    /** Une modification faite sur ce serveur s'applique aussitôt ; sur un autre, sous 5 s. */
    private static final long TTL_MS = 5_000;

    private final FeatureFlagRepository repository;
    private final AdminLogService adminLog;
    private final TransactionTemplate transactions;
    private final ApplicationEventPublisher events;
    private volatile Snapshot snapshot;

    public FeatureDtos.ActiveFeatures activeFor(AppPrincipal principal) {
        Map<FeatureCode, Map<String, Integer>> active = new EnumMap<>(FeatureCode.class);
        Instant now = Instant.now();
        Map<FeatureCode, Flag> flags = flags();
        flags.forEach((code, flag) -> {
            if (isActive(code, flags, principal, now)) {
                active.put(code, flag.config());
            }
        });
        return new FeatureDtos.ActiveFeatures(active);
    }

    public boolean isActive(FeatureCode code, AppPrincipal principal) {
        return isActive(code, flags(), principal, Instant.now());
    }

    /**
     * Active pour cette personne : module livré, allumé, dans sa période, dans son pourcentage, et tous les modules
     * dont il dépend actifs eux aussi (couper les abonnements coupe donc aussi les paiements).
     */
    static boolean isActive(FeatureCode code, Map<FeatureCode, Flag> flags, AppPrincipal principal, Instant now) {
        Flag flag = flags.get(code);
        if (flag == null || flag.delivery() == null || !flag.delivery().delivered()) {
            return false;
        }
        for (FeatureCode required : code.requires()) {
            if (!isActive(required, flags, principal, now)) {
                return false;
            }
        }
        boolean staff = principal != null && !"USER".equals(principal.role());
        if (flag.state() == FeatureState.DISABLED) {
            return false;
        }
        if (flag.state() == FeatureState.TEST || flag.delivery() != FeatureDelivery.APPROVED) {
            // Essai interne ; une fonction payante n'est montrée qu'au Super Admin (cahier des charges, règle de gouvernance).
            return code.paid() ? principal != null && principal.isSuperAdmin() : staff;
        }
        if (flag.startsAt() != null && now.isBefore(flag.startsAt())
                || flag.endsAt() != null && !now.isBefore(flag.endsAt())) {
            return false;
        }
        if (flag.percentage() >= 100 || staff) {
            return true;
        }
        // Répartition stable : un utilisateur garde la fonctionnalité quand le pourcentage augmente.
        return principal != null && Math.floorMod((code.name() + principal.id()).hashCode(), 100) < flag.percentage();
    }

    /** Relit l'état en base à la prochaine consultation. */
    public void refresh() {
        snapshot = null;
    }

    /** Active pour tout le monde en ce moment (hors pourcentage) : moment de publier son annonce. */
    public boolean isLive(FeatureCode code) {
        return live(code, flags(), Instant.now());
    }

    /** Approuvée, allumée pour tous, dans sa période, et ses dépendances aussi. */
    static boolean live(FeatureCode code, Map<FeatureCode, Flag> flags, Instant now) {
        Flag flag = flags.get(code);
        return flag != null && flag.delivery() == FeatureDelivery.APPROVED
                && code.requires().stream().allMatch(r -> live(r, flags, now))
                && flag.state() == FeatureState.ENABLED
                && (flag.startsAt() == null || !now.isBefore(flag.startsAt()))
                && (flag.endsAt() == null || now.isBefore(flag.endsAt()));
    }

    public int config(FeatureCode code, String key) {
        Flag flag = flags().get(code);
        Integer value = flag == null ? null : flag.config().get(key);
        if (value == null) {
            throw new IllegalStateException("Configuration absente : " + code + "." + key);
        }
        return value;
    }

    private Map<FeatureCode, Flag> flags() {
        Snapshot current = snapshot;
        long now = System.currentTimeMillis();
        if (current == null || current.expiresAt() <= now) {
            current = new Snapshot(load(), now + TTL_MS);
            snapshot = current;
        }
        return current.flags();
    }

    private Map<FeatureCode, Flag> load() {
        return Objects.requireNonNull(transactions.execute(status -> read()));
    }

    private Map<FeatureCode, Flag> read() {
        Map<FeatureCode, Flag> flags = new EnumMap<>(FeatureCode.class);
        for (FeatureFlag f : repository.findAll()) {
            FeatureRollout r = f.rollout();
            flags.put(f.getCode(), new Flag(f.getState(), r.getPercentage(), r.getStartsAt(), r.getEndsAt(),
                    f.getConfigurations().stream().collect(Collectors.toUnmodifiableMap(
                            FeatureConfiguration::getConfigKey, FeatureConfiguration::getConfigValue)),
                    f.getDelivery()));
        }
        return flags;
    }

    /** Après une modification, la prochaine lecture repart de la base, une fois l'enregistrement terminé. */
    private void forget() {
        snapshot = null;
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCompletion(int status) {
                    snapshot = null;
                }
            });
        }
    }

    /** Les modules payants ne sont montrés qu'à qui pilote les fonctionnalités (le Super Admin). */
    @Transactional(readOnly = true)
    public List<FeatureDtos.AdminFeature> listForAdmin(AppPrincipal viewer) {
        boolean pilot = viewer.permissions().contains("FEATURES_MANAGE");
        Map<FeatureCode, Flag> flags = flags();
        return repository.findAll().stream().filter(f -> pilot || !f.getCode().paid())
                .sorted(java.util.Comparator.comparing(FeatureFlag::getCode)).map(f -> toAdmin(f, flags)).toList();
    }

    @Transactional
    public FeatureDtos.AdminFeature update(AppPrincipal actor, Long id, FeatureDtos.UpdateFeature request) {
        FeatureFlag flag = load(id);
        checkCanRun(flag, request);
        String before = describe(flag);
        flag.setState(request.state());
        flag.rollout().setPercentage(request.percentage());
        if (request.configuration() != null) {
            request.configuration().forEach((key, value) -> applyConfig(flag, key, value));
        }
        forget();
        adminLog.record(actor, "FEATURE_UPDATED", flag.getCode().name(), before + " -> " + describe(flag));
        events.publishEvent(new FeatureChanged(flag.getCode()));
        return toAdmin(flag, null);
    }

    /**
     * Séquence du cahier des charges (11.0, 11.2) : un module non livré ne s'allume pas ; un module livré mais pas encore
     * approuvé ne peut être qu'essayé en interne ; ses dépendances doivent être actives ; une fonction payante demande
     * de retaper son code.
     */
    private void checkCanRun(FeatureFlag flag, FeatureDtos.UpdateFeature request) {
        if (request.state() == FeatureState.DISABLED) {
            return;
        }
        FeatureDelivery delivery = flag.getDelivery();
        if (delivery == null || !delivery.delivered()) {
            throw BusinessException.conflict("FEATURE_NOT_DELIVERED");
        }
        if (request.state() == FeatureState.ENABLED && delivery != FeatureDelivery.APPROVED) {
            throw BusinessException.conflict("FEATURE_NOT_APPROVED");
        }
        if (request.state() == FeatureState.ENABLED) {
            Map<FeatureCode, Flag> flags = read();
            if (flag.getCode().requires().stream().anyMatch(r -> !live(r, flags, Instant.now()))) {
                throw BusinessException.conflict("FEATURE_DEPENDENCY");
            }
            if (flag.getCode().paid() && flag.getState() != FeatureState.ENABLED
                    && !flag.getCode().name().equals(request.confirmation())) {
                throw BusinessException.badRequest("FEATURE_CONFIRMATION_REQUIRED");
            }
        }
    }

    /** Décision du Super Admin sur un module présenté (Approuver, Demander des corrections, Refuser). */
    @Transactional
    public FeatureDtos.AdminFeature review(AppPrincipal actor, Long id, FeatureDtos.Review review) {
        FeatureFlag flag = load(id);
        FeatureDelivery from = flag.getDelivery();
        String note = review.note() == null ? null : review.note().trim();
        FeatureDelivery to = switch (review.decision()) {
            case APPROVE -> from == FeatureDelivery.READY_FOR_REVIEW ? FeatureDelivery.APPROVED : null;
            case CHANGES -> from.delivered() && flag.getState() == FeatureState.DISABLED
                    ? FeatureDelivery.CHANGES_REQUIRED : null;
            case REJECT -> from.delivered() && flag.getState() == FeatureState.DISABLED ? FeatureDelivery.REJECTED : null;
        };
        if (to == null) {
            throw BusinessException.conflict("FEATURE_REVIEW_INVALID");
        }
        if (review.decision() != FeatureDtos.Decision.APPROVE && (note == null || note.isEmpty())) {
            throw BusinessException.badRequest("FEATURE_REVIEW_NOTE_REQUIRED");
        }
        flag.setDelivery(to);
        flag.setReviewNote(note == null || note.isEmpty() ? null : note);
        flag.setReviewedBy(actor.email());
        flag.setReviewedAt(Instant.now());
        forget();
        adminLog.record(actor, "FEATURE_REVIEWED", flag.getCode().name(),
                from + " -> " + to + (note == null || note.isEmpty() ? "" : " : " + note));
        return toAdmin(flag, null);
    }

    @Transactional
    public FeatureDtos.AdminFeature schedule(AppPrincipal actor, Long id, FeatureDtos.ScheduleFeature request) {
        if (request.startsAt() != null && request.endsAt() != null && !request.startsAt().isBefore(request.endsAt())) {
            throw BusinessException.badRequest("SCHEDULE_INVALID");
        }
        FeatureFlag flag = load(id);
        String before = describe(flag);
        flag.rollout().setStartsAt(request.startsAt());
        flag.rollout().setEndsAt(request.endsAt());
        forget();
        adminLog.record(actor, "FEATURE_SCHEDULED", flag.getCode().name(), before + " -> " + describe(flag));
        events.publishEvent(new FeatureChanged(flag.getCode()));
        return toAdmin(flag, null);
    }

    private void applyConfig(FeatureFlag flag, String key, Integer value) {
        FeatureConfiguration config = flag.getConfigurations().stream()
                .filter(c -> c.getConfigKey().equals(key)).findFirst()
                .orElseThrow(() -> BusinessException.badRequest("CONFIG_UNKNOWN"));
        if (value == null || value < config.getMinValue() || value > config.getMaxValue()) {
            throw BusinessException.badRequest("SETTING_VALUE_INVALID");
        }
        config.setConfigValue(value);
    }

    private FeatureFlag load(Long id) {
        return repository.findById(id).orElseThrow(() -> BusinessException.notFound("FEATURE_NOT_FOUND"));
    }

    private String describe(FeatureFlag flag) {
        FeatureRollout r = flag.rollout();
        return flag.getState() + " " + r.getPercentage() + "% [" + r.getStartsAt() + " ; " + r.getEndsAt() + "] "
                + flag.getConfigurations().stream().map(c -> c.getConfigKey() + "=" + c.getConfigValue())
                .collect(Collectors.joining(","));
    }

    private FeatureDtos.AdminFeature toAdmin(FeatureFlag f, Map<FeatureCode, Flag> known) {
        Map<FeatureCode, Flag> flags = known == null ? read() : known;
        Instant now = Instant.now();
        List<FeatureCode> blockedBy = f.getCode().requires().stream().filter(r -> !live(r, flags, now)).toList();
        return new FeatureDtos.AdminFeature(f.getId(), f.getCode(), f.getState(), f.rollout().getPercentage(),
                f.rollout().getStartsAt(), f.rollout().getEndsAt(), f.getConfigurations().stream()
                .map(c -> new FeatureDtos.ConfigDto(c.getConfigKey(), c.getConfigValue(), c.getMinValue(),
                        c.getMaxValue())).toList(), f.getDelivery(), f.getCode().paid(), f.getCode().requires(),
                blockedBy, f.getReviewNote(), f.getReviewedBy(), f.getReviewedAt());
    }
}
