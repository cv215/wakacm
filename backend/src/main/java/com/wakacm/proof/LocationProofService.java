package com.wakacm.proof;

import com.wakacm.common.FileStorage;
import com.wakacm.common.Tokens;
import com.wakacm.configuration.WakacmProperties;
import com.wakacm.exception.BusinessException;
import com.wakacm.location.Place;
import com.wakacm.location.PlaceService;
import com.wakacm.user.User;
import com.wakacm.user.UserRepository;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.Resource;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

/**
 * Preuve de position : la personne envoie sa position GPS du moment et une photo prise à l'instant. Elle reçoit un
 * lien impossible à deviner (256 bits) qu'elle transmet à qui doit la vérifier (ex. administrateurs KIFAA). Le lien
 * expire au bout de 72 heures ; retiré ou expiré, la photo est effacée de la base.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class LocationProofService {
    /** Le lien et sa photo ne vivent que 72 heures ; seules les photos d'adresses sont conservées. */
    static final Duration LIFETIME = Duration.ofHours(72);
    /** Au-delà, la position ne permet pas de dire où était la personne. */
    static final double MAX_ACCURACY_M = 100;

    private final LocationProofRepository proofs;
    private final UserRepository users;
    private final FileStorage storage;
    private final PlaceService places;
    private final WakacmProperties properties;

    @Transactional
    public LocationProofDtos.Created create(Long userId, double lat, double lon, Double accuracyM, Boolean mocked,
                                            MultipartFile photo, String language) {
        if (lat < -90 || lat > 90 || lon < -180 || lon > 180 || lat == 0 && lon == 0) {
            throw BusinessException.badRequest("POSITION_INVALID");
        }
        if (accuracyM == null || accuracyM <= 0 || accuracyM > MAX_ACCURACY_M) {
            throw BusinessException.badRequest("POSITION_NOT_PRECISE");
        }
        if (photo == null || photo.isEmpty()) {
            throw BusinessException.badRequest("PHOTO_REQUIRED");
        }
        Instant now = Instant.now();
        String token = Tokens.generate();
        LocationProof proof = new LocationProof();
        proof.setUserId(userId);
        proof.setTokenHash(Tokens.hash(token));
        proof.setLatitude(lat);
        proof.setLongitude(lon);
        proof.setAccuracyM(Math.round(accuracyM * 10) / 10.0);
        proof.setMocked(mocked);
        proof.setAddress(address(lat, lon, language));
        proof.setPhotoFile(storage.storeImage(photo));
        proof.setExpiresAt(now.plus(LIFETIME));
        proofs.save(proof);
        return new LocationProofDtos.Created(proof.getId(), token, properties.frontendUrl() + "/preuve/" + token,
                proof.getExpiresAt());
    }

    /** Ouverture du lien : chaque consultation est comptée, pour que la personne sache qu'il a servi. */
    @Transactional
    public LocationProofDtos.View view(String token) {
        LocationProof proof = loadActive(token);
        proof.setViews(proof.getViews() + 1);
        proof.setLastViewedAt(Instant.now());
        User user = users.findById(proof.getUserId()).orElseThrow(() -> BusinessException.notFound("PROOF_EXPIRED"));
        String person = Stream.of(user.getFirstName(), user.getLastName()).filter(s -> s != null && !s.isBlank())
                .collect(Collectors.joining(" "));
        return new LocationProofDtos.View(reference(proof), person, proof.getLatitude(), proof.getLongitude(),
                proof.getAccuracyM(), proof.getMocked(), proof.getAddress(), proof.getCreatedAt(),
                proof.getExpiresAt(), proof.getViews());
    }

    /** Pour l'envoi à KIFAA : la preuve telle qu'enregistrée (photo comprise), sans compter de consultation. */
    @Transactional(readOnly = true)
    public Snapshot snapshot(String token) {
        LocationProof proof = loadActive(token);
        User user = users.findById(proof.getUserId()).orElseThrow(() -> BusinessException.notFound("PROOF_EXPIRED"));
        String person = Stream.of(user.getFirstName(), user.getLastName()).filter(s -> s != null && !s.isBlank())
                .collect(Collectors.joining(" "));
        byte[] bytes;
        try (var in = storage.load(proof.getPhotoFile()).getInputStream()) {
            bytes = in.readAllBytes();
        } catch (java.io.IOException e) {
            throw new IllegalStateException("Photo de preuve illisible", e);
        }
        return new Snapshot(new LocationProofDtos.View(reference(proof), person, proof.getLatitude(), proof.getLongitude(),
                proof.getAccuracyM(), proof.getMocked(), proof.getAddress(), proof.getCreatedAt(), proof.getExpiresAt(),
                proof.getViews()), bytes);
    }

    public record Snapshot(LocationProofDtos.View view, byte[] photo) {}

    @Transactional(readOnly = true)
    public Resource photo(String token) {
        return storage.load(loadActive(token).getPhotoFile());
    }

    @Transactional(readOnly = true)
    public List<LocationProofDtos.Mine> mine(Long userId) {
        Instant now = Instant.now();
        return proofs.findTop30ByUserIdOrderByIdDesc(userId).stream()
                .map(p -> new LocationProofDtos.Mine(p.getId(), p.getLatitude(), p.getLongitude(), p.getAccuracyM(),
                        p.getAddress(), p.getCreatedAt(), p.getExpiresAt(), p.active(now), p.getViews(),
                        p.getLastViewedAt()))
                .toList();
    }

    /** Retirer un lien le rend inutilisable tout de suite et efface la photo. */
    @Transactional
    public void revoke(Long userId, Long id) {
        LocationProof proof = proofs.findById(id).filter(p -> p.getUserId().equals(userId))
                .orElseThrow(() -> BusinessException.notFound("PROOF_NOT_FOUND"));
        if (proof.getRevokedAt() == null) {
            proof.setRevokedAt(Instant.now());
        }
        erasePhoto(proof);
    }

    /** Suppression du compte : les photos partent avec lui (les lignes suivent par la clé étrangère). */
    @Transactional
    public void deletePhotosOf(Long userId) {
        proofs.findByUserIdAndPhotoFileIsNotNull(userId).forEach(this::erasePhoto);
    }

    @Scheduled(fixedDelay = 600_000, initialDelay = 120_000)
    @Transactional
    public void eraseExpiredPhotos() {
        List<LocationProof> expired = proofs.findTop200ByPhotoFileIsNotNullAndExpiresAtBefore(Instant.now());
        expired.forEach(this::erasePhoto);
        if (!expired.isEmpty()) {
            log.info("{} photo(s) de preuve de position expirée(s) effacée(s).", expired.size());
        }
    }

    private void erasePhoto(LocationProof proof) {
        if (proof.getPhotoFile() != null) {
            storage.delete(proof.getPhotoFile());
            proof.setPhotoFile(null);
        }
    }

    private LocationProof loadActive(String token) {
        Instant now = Instant.now();
        return proofs.findByTokenHash(Tokens.hash(token)).filter(p -> p.active(now))
                .orElseThrow(() -> BusinessException.notFound("PROOF_EXPIRED"));
    }

    private static String reference(LocationProof proof) {
        return "MW-" + proof.getTokenHash().substring(0, 8).toUpperCase();
    }

    /** Adresse lisible du point, si le service de cartes répond ; la preuve n'en dépend pas. */
    private String address(double lat, double lon, String language) {
        try {
            Place place = places.reverse(lat, lon, language);
            if (place == null) {
                return null;
            }
            String text = place.detail() == null || place.detail().isBlank() ? place.name()
                    : place.name() + ", " + place.detail();
            return text.length() > 300 ? text.substring(0, 300) : text;
        } catch (RuntimeException e) {
            log.info("Adresse de la preuve indisponible ({}).", e.getClass().getSimpleName());
            return null;
        }
    }
}
