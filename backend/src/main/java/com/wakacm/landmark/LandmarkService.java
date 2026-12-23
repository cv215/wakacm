package com.wakacm.landmark;

import com.wakacm.administration.AdminLogService;
import com.wakacm.common.FileStorage;
import com.wakacm.common.GeoUtils;
import com.wakacm.common.PageResponse;
import com.wakacm.exception.BusinessException;
import com.wakacm.location.PlaceService;
import com.wakacm.notification.NotificationService;
import com.wakacm.notification.NotificationType;
import com.wakacm.security.AppPrincipal;
import java.time.LocalTime;
import java.util.LinkedHashSet;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

@Service
@RequiredArgsConstructor
public class LandmarkService {
    /** Au-delà, le point peut tomber chez le voisin. */
    private static final int MAX_ACCURACY_M = 30;
    /** Deux adresses ne partagent jamais le même point : il faut au moins cet écart, celui de deux portes voisines. */
    static final int MIN_GAP_M = 5;
    /** Catégorie d'un domicile : la seule sans heures d'ouverture. */
    static final String HOME = "HOME";

    private final LandmarkRepository landmarks;
    private final LandmarkCategoryRepository categories;
    private final LandmarkMapper mapper;
    private final NotificationService notifications;
    private final AdminLogService adminLog;
    private final FileStorage storage;
    private final PlaceService places;
    private final FixRequestMail fixMail;

    @Transactional(readOnly = true)
    public List<LandmarkDtos.LandmarkDto> inBox(GeoUtils.BoundingBox box) {
        return landmarks.findApprovedInBox(box.south(), box.west(), box.north(), box.east()).stream()
                .map(mapper::toDto).toList();
    }

    /** Proposition d'un utilisateur, localisé sur place : invisible tant qu'elle n'est pas validée. */
    @Transactional
    public LandmarkDtos.LandmarkDto contribute(Long userId, LandmarkDtos.Contribution request) {
        if (request.accuracyM() == null || request.accuracyM() > MAX_ACCURACY_M) {
            throw BusinessException.badRequest("POSITION_NOT_PRECISE");
        }
        PlaceService.Area area = places.area(request.lat(), request.lon());
        String neighborhood = area.nearby().contains(request.neighborhood()) ? request.neighborhood()
                : area.neighborhood();
        Landmark landmark = new Landmark();
        landmark.setStatus(ContributionStatus.PENDING);
        landmark.setCreatedBy(userId);
        apply(landmark, new LandmarkDtos.SaveLandmark(request.name(), request.localNames(), request.category(),
                request.description(), area.city(), neighborhood, request.sector(), request.lat(), request.lon(),
                request.openingTime(), request.closingTime()));
        landmark.setAccuracyM(request.accuracyM());
        return mapper.toDto(landmarks.save(landmark));
    }

    @Transactional(readOnly = true)
    public List<LandmarkDtos.LandmarkDto> mine(Long userId) {
        return landmarks.findByCreatedByOrderByIdDesc(userId).stream().map(mapper::toDto).toList();
    }

    /**
     * L'auteur peut joindre ou remplacer la photo tant que le lieu n'a pas été examiné, puis en ajouter une à son lieu
     * publié qui n'en a pas (photo refusée par un administrateur). La nouvelle photo attend d'être vérifiée.
     */
    @Transactional
    public LandmarkDtos.LandmarkDto contributePhoto(Long userId, Long id, MultipartFile file) {
        Landmark landmark = load(id);
        if (!userId.equals(landmark.getCreatedBy())) {
            throw BusinessException.notFound("LANDMARK_NOT_FOUND");
        }
        boolean open = landmark.getStatus() == ContributionStatus.PENDING
                || landmark.getStatus() == ContributionStatus.TO_FIX
                || landmark.getStatus() == ContributionStatus.APPROVED && landmark.getPhotoFile() == null;
        if (!open) {
            throw BusinessException.conflict("ALREADY_PROCESSED");
        }
        replacePhoto(landmark, storage.storeImage(file));
        landmark.setPhotoChecked(false);
        return mapper.toDto(landmark);
    }

    @Transactional(readOnly = true)
    public PageResponse<LandmarkDtos.LandmarkDto> photosToCheck(int page, int size) {
        return PageResponse.of(landmarks.findByPhotoFileIsNotNullAndPhotoCheckedFalseOrderByIdDesc(
                PageResponse.request(page, size)), mapper::toDto);
    }

    /** Photo acceptée, ou supprimée avec un message à son auteur pour qu'il en envoie une autre. */
    @Transactional
    public LandmarkDtos.LandmarkDto decidePhoto(AppPrincipal actor, Long id, boolean approved, String comment) {
        Landmark landmark = load(id);
        if (landmark.getPhotoFile() == null) {
            throw BusinessException.notFound("PHOTO_NOT_FOUND");
        }
        if (approved && landmark.getStatus() == ContributionStatus.PENDING) {
            // Accepter la photo d'un lieu en attente, c'est l'avoir vu en entier : le lieu est publié avec elle.
            return decide(actor, id, true, comment);
        }
        if (approved) {
            landmark.setPhotoChecked(true);
        } else {
            replacePhoto(landmark, null);
            landmark.setPhotoChecked(false);
            if (landmark.getCreatedBy() != null) {
                notifications.notify(landmark.getCreatedBy(), NotificationType.PHOTO_REJECTED, subject(landmark),
                        comment);
            }
        }
        adminLog.record(actor, approved ? "PHOTO_APPROVED" : "PHOTO_REJECTED", "landmark:" + id, landmark.getName());
        return mapper.toDto(landmark);
    }

    @Transactional
    public LandmarkDtos.LandmarkDto setPhoto(AppPrincipal actor, Long id, MultipartFile file) {
        Landmark landmark = load(id);
        replacePhoto(landmark, storage.storeImage(file));
        landmark.setPhotoChecked(true);
        adminLog.record(actor, "LANDMARK_PHOTO_UPDATED", "landmark:" + id, landmark.getName());
        return mapper.toDto(landmark);
    }

    @Transactional
    public LandmarkDtos.LandmarkDto removePhoto(AppPrincipal actor, Long id) {
        Landmark landmark = load(id);
        replacePhoto(landmark, null);
        adminLog.record(actor, "LANDMARK_PHOTO_REMOVED", "landmark:" + id, landmark.getName());
        return mapper.toDto(landmark);
    }

    /** Avant validation, la photo n'est visible que de son auteur et des personnes qui l'examinent. */
    @Transactional(readOnly = true)
    public Resource photo(AppPrincipal me, Long id) {
        Landmark landmark = load(id);
        boolean visible = landmark.getStatus() == ContributionStatus.APPROVED
                || me.id().equals(landmark.getCreatedBy())
                || me.permissions().contains("CONTRIBUTIONS_VALIDATE") || me.permissions().contains("LANDMARKS_MANAGE");
        if (!visible || landmark.getPhotoFile() == null) {
            throw BusinessException.notFound("PHOTO_NOT_FOUND");
        }
        return storage.load(landmark.getPhotoFile());
    }

    /** Les lieux validés restent sur la carte après la suppression d'un compte, mais ses photos partent avec lui. */
    @Transactional
    public void deletePhotosOf(Long userId) {
        landmarks.findByCreatedByAndPhotoFileIsNotNull(userId).forEach(l -> replacePhoto(l, null));
    }

    @Transactional(readOnly = true)
    public PageResponse<LandmarkDtos.LandmarkDto> byStatus(ContributionStatus status, int page, int size) {
        return PageResponse.of(landmarks.findByStatusOrderByIdDesc(status, PageResponse.request(page, size)),
                mapper::toDto);
    }

    @Transactional
    public LandmarkDtos.LandmarkDto decide(AppPrincipal actor, Long id, boolean approved, String comment) {
        Landmark landmark = load(id);
        if (landmark.getStatus() != ContributionStatus.PENDING) {
            throw BusinessException.conflict("ALREADY_PROCESSED");
        }
        landmark.setStatus(approved ? ContributionStatus.APPROVED : ContributionStatus.REJECTED);
        // La photo jointe a été vue en même temps que le lieu.
        landmark.setPhotoChecked(approved && landmark.getPhotoFile() != null);
        if (!approved) {
            landmark.setAddressKey(null);
        }
        if (landmark.getCreatedBy() != null) {
            notifications.notify(landmark.getCreatedBy(),
                    approved ? NotificationType.CONTRIBUTION_APPROVED : NotificationType.CONTRIBUTION_REJECTED,
                    subject(landmark), comment);
        }
        adminLog.record(actor, approved ? "CONTRIBUTION_APPROVED" : "CONTRIBUTION_REJECTED", "landmark:" + id,
                landmark.getName());
        return mapper.toDto(landmark);
    }

    /**
     * L'examen trouve un problème réparable (photo floue, point mal placé, mauvais nom…) : au lieu de refuser,
     * l'adresse passe « à corriger », son auteur reçoit une notification (et un e-mail) avec la liste des problèmes,
     * et l'adresse lui reste réservée.
     */
    @Transactional
    public LandmarkDtos.LandmarkDto requestFix(AppPrincipal actor, Long id, LandmarkDtos.FixRequest request) {
        Landmark landmark = load(id);
        if (landmark.getStatus() != ContributionStatus.PENDING && landmark.getStatus() != ContributionStatus.TO_FIX) {
            throw BusinessException.conflict("ALREADY_PROCESSED");
        }
        if (landmark.getCreatedBy() == null) {
            throw BusinessException.conflict("AUTHOR_UNKNOWN");
        }
        String comment = request.comment() == null || request.comment().isBlank() ? null : request.comment().trim();
        landmark.setStatus(ContributionStatus.TO_FIX);
        landmark.setFixIssues(String.join(",", new LinkedHashSet<>(request.issues())));
        landmark.setFixComment(comment);
        notifications.notify(landmark.getCreatedBy(), NotificationType.CONTRIBUTION_TO_FIX, subject(landmark), comment);
        fixMail.send(landmark, request.issues(), comment);
        adminLog.record(actor, "CONTRIBUTION_FIX_REQUESTED", "landmark:" + id,
                landmark.getName() + " · " + landmark.getFixIssues());
        return mapper.toDto(landmark);
    }

    /**
     * L'auteur corrige son adresse « à corriger » : elle repart en attente d'examen. Un nouveau point doit être pris
     * sur place, avec la même exigence de précision que la première fois ; sinon le point d'origine est gardé.
     */
    @Transactional
    public LandmarkDtos.LandmarkDto correct(Long userId, Long id, LandmarkDtos.Contribution request) {
        Landmark landmark = load(id);
        if (!userId.equals(landmark.getCreatedBy())) {
            throw BusinessException.notFound("LANDMARK_NOT_FOUND");
        }
        if (landmark.getStatus() != ContributionStatus.TO_FIX) {
            throw BusinessException.conflict("ALREADY_PROCESSED");
        }
        boolean moved = landmark.getLatitude() != request.lat() || landmark.getLongitude() != request.lon();
        if (moved && (request.accuracyM() == null || request.accuracyM() > MAX_ACCURACY_M)) {
            throw BusinessException.badRequest("POSITION_NOT_PRECISE");
        }
        PlaceService.Area area = places.area(request.lat(), request.lon());
        String neighborhood = area.nearby().contains(request.neighborhood()) ? request.neighborhood()
                : area.neighborhood();
        Double accuracy = landmark.getAccuracyM();
        apply(landmark, new LandmarkDtos.SaveLandmark(request.name(), request.localNames(), request.category(),
                request.description(), area.city(), neighborhood, request.sector(), request.lat(), request.lon(),
                request.openingTime(), request.closingTime()));
        landmark.setAccuracyM(moved ? request.accuracyM() : accuracy);
        landmark.setStatus(ContributionStatus.PENDING);
        landmark.setFixIssues(null);
        landmark.setFixComment(null);
        return mapper.toDto(landmark);
    }

    @Transactional
    public LandmarkDtos.LandmarkDto save(AppPrincipal actor, Long id, LandmarkDtos.SaveLandmark request) {
        Landmark landmark = id == null ? new Landmark() : load(id);
        if (id == null) {
            landmark.setStatus(ContributionStatus.APPROVED);
        }
        apply(landmark, request);
        landmarks.save(landmark);
        adminLog.record(actor, id == null ? "LANDMARK_CREATED" : "LANDMARK_UPDATED", "landmark:" + landmark.getId(),
                landmark.getName());
        return mapper.toDto(landmark);
    }

    @Transactional
    public void delete(AppPrincipal actor, Long id) {
        Landmark landmark = load(id);
        replacePhoto(landmark, null);
        landmarks.delete(landmark);
        adminLog.record(actor, "LANDMARK_DELETED", "landmark:" + id, landmark.getName());
    }

    /** L'auteur reçoit l'adresse complète, prête à partager. */
    private static String subject(Landmark landmark) {
        String address = landmark.address();
        return address.length() <= 200 ? address : landmark.getName();
    }

    private void apply(Landmark landmark, LandmarkDtos.SaveLandmark request) {
        if (!GeoUtils.CAMEROON.contains(request.lat(), request.lon())) {
            throw BusinessException.badRequest("OUTSIDE_COVERAGE");
        }
        categories.lockForPlaces();
        GeoUtils.BoundingBox box = GeoUtils.BoundingBox.around(request.lat(), request.lon(), MIN_GAP_M + 1);
        boolean pointTaken = landmarks.findActiveInBox(box.south(), box.west(), box.north(), box.east()).stream()
                .filter(other -> !other.getId().equals(landmark.getId()))
                .anyMatch(other -> GeoUtils.distance(request.lat(), request.lon(), other.getLatitude(),
                        other.getLongitude()) < MIN_GAP_M);
        if (pointTaken) {
            throw BusinessException.conflict("ADDRESS_POINT_TAKEN");
        }
        String sector = request.sector() == null || request.sector().isBlank() ? null : request.sector().trim();
        String name = AddressKey.placeName(AddressKey.placeName(request.name(), request.neighborhood(), request.city()),
                sector == null ? request.neighborhood() : sector, request.city());
        String addressKey = AddressKey.of(name, request.neighborhood(), request.city());
        if (landmarks.findByAddressKey(addressKey).filter(other -> !other.getId().equals(landmark.getId())).isPresent()) {
            throw BusinessException.conflict("ADDRESS_ALREADY_USED");
        }
        if (landmark.getLatitude() != request.lat() || landmark.getLongitude() != request.lon()) {
            landmark.setAccuracyM(null);
        }
        landmark.setAddressKey(landmark.getStatus() == ContributionStatus.REJECTED ? null : addressKey);
        // Une catégorie retirée n'est plus proposée, sauf au lieu qui l'avait déjà.
        landmark.setCategory(categories.findByCode(request.category())
                .filter(c -> c.isActive() || landmark.getCategory() != null && c.getId().equals(landmark.getCategory().getId()))
                .orElseThrow(() -> BusinessException.badRequest("CATEGORY_UNKNOWN")));
        landmark.setName(name);
        landmark.setDescription(request.description());
        landmark.setCity(request.city().trim());
        landmark.setNeighborhood(request.neighborhood().trim());
        landmark.setSector(sector);
        landmark.setLatitude(request.lat());
        landmark.setLongitude(request.lon());
        applyHours(landmark, request);
        landmark.getLocalNames().clear();
        if (request.localNames() != null) {
            request.localNames().stream().map(String::trim)
                    .collect(java.util.stream.Collectors.toCollection(LinkedHashSet::new))
                    .forEach(landmark.getLocalNames()::add);
        }
    }

    /**
     * Un domicile n'a pas d'horaires. Tout autre lieu nouveau doit avoir ses deux heures ; un lieu déjà enregistré
     * sans horaires peut le rester (on ne les invente pas), mais une heure seule n'est jamais acceptée.
     */
    private static void applyHours(Landmark landmark, LandmarkDtos.SaveLandmark request) {
        if (HOME.equals(request.category())) {
            landmark.setOpeningTime(null);
            landmark.setClosingTime(null);
            return;
        }
        boolean opening = request.openingTime() != null && !request.openingTime().isBlank();
        boolean closing = request.closingTime() != null && !request.closingTime().isBlank();
        if (opening != closing || !opening && landmark.getId() == null) {
            throw BusinessException.badRequest("OPENING_HOURS_REQUIRED");
        }
        landmark.setOpeningTime(opening ? LocalTime.parse(request.openingTime()) : null);
        landmark.setClosingTime(closing ? LocalTime.parse(request.closingTime()) : null);
    }

    private void replacePhoto(Landmark landmark, String fileName) {
        String previous = landmark.getPhotoFile();
        landmark.setPhotoFile(fileName);
        if (previous != null) {
            storage.delete(previous);
        }
    }

    private Landmark load(Long id) {
        return landmarks.findById(id).orElseThrow(() -> BusinessException.notFound("LANDMARK_NOT_FOUND"));
    }
}
