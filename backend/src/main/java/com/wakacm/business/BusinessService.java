package com.wakacm.business;

import com.wakacm.administration.AdminLogService;
import com.wakacm.common.FileStorage;
import com.wakacm.common.GeoUtils;
import com.wakacm.common.PageResponse;
import com.wakacm.exception.BusinessException;
import com.wakacm.security.AppPrincipal;
import com.wakacm.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

@Service
@RequiredArgsConstructor
public class BusinessService {
    private static final int MAX_PHOTOS = 8;

    private final BusinessRepository businesses;
    private final BusinessCategoryRepository categories;
    private final BusinessReviewRepository reviews;
    private final BusinessPhotoRepository photos;
    private final BusinessMapper mapper;
    private final UserRepository users;
    private final FileStorage storage;
    private final AdminLogService adminLog;

    @Transactional(readOnly = true)
    public PageResponse<BusinessDtos.BusinessDto> list(String category, int page, int size) {
        return PageResponse.of(businesses.list(category, PageResponse.request(page, size)), this::toDto);
    }

    @Transactional(readOnly = true)
    public BusinessDtos.BusinessDetail get(Long viewerId, Long id) {
        return new BusinessDtos.BusinessDetail(toDto(load(id)),
                reviews.findByBusinessIdOrderByIdDesc(id, PageRequest.of(0, 50)).stream()
                        .map(r -> mapper.toDto(r, viewerId)).toList());
    }

    /** Un seul avis par personne et par établissement : un second envoi remplace le premier. */
    @Transactional
    public BusinessDtos.BusinessDetail review(Long userId, Long id, BusinessDtos.SaveReview request) {
        load(id);
        BusinessReview review = reviews.findByBusinessIdAndUserId(id, userId).orElseGet(() -> {
            BusinessReview created = new BusinessReview();
            created.setBusinessId(id);
            created.setUser(users.getReferenceById(userId));
            return created;
        });
        review.setRating(request.rating());
        review.setComment(request.comment());
        reviews.saveAndFlush(review);
        return get(userId, id);
    }

    @Transactional
    public BusinessDtos.BusinessDto save(AppPrincipal actor, Long id, BusinessDtos.SaveBusiness request) {
        if (!GeoUtils.CAMEROON.contains(request.lat(), request.lon())) {
            throw BusinessException.badRequest("OUTSIDE_COVERAGE");
        }
        Business b = id == null ? new Business() : load(id);
        b.setCategory(categories.findByCode(request.category())
                .orElseThrow(() -> BusinessException.badRequest("CATEGORY_UNKNOWN")));
        b.setName(request.name().trim());
        b.setDescription(request.description());
        b.setAddress(request.address());
        b.setCity(request.city());
        b.setPhone(request.phone());
        b.setOpeningHours(request.openingHours());
        b.setServices(request.services());
        b.setLatitude(request.lat());
        b.setLongitude(request.lon());
        businesses.save(b);
        adminLog.record(actor, id == null ? "BUSINESS_CREATED" : "BUSINESS_UPDATED", "business:" + b.getId(),
                b.getName());
        return toDto(b);
    }

    @Transactional
    public void delete(AppPrincipal actor, Long id) {
        Business b = load(id);
        photos.findByBusinessId(id).forEach(p -> storage.delete(p.getFileName()));
        businesses.delete(b);
        adminLog.record(actor, "BUSINESS_DELETED", "business:" + id, b.getName());
    }

    @Transactional
    public BusinessDtos.BusinessDto addPhoto(AppPrincipal actor, Long id, MultipartFile file) {
        Business b = load(id);
        if (photos.findByBusinessId(id).size() >= MAX_PHOTOS) {
            throw BusinessException.badRequest("TOO_MANY_PHOTOS");
        }
        BusinessPhoto photo = new BusinessPhoto();
        photo.setBusinessId(id);
        photo.setFileName(storage.storeImage(file));
        photos.saveAndFlush(photo);
        adminLog.record(actor, "BUSINESS_PHOTO_ADDED", "business:" + id, b.getName());
        return toDto(b);
    }

    @Transactional(readOnly = true)
    public Resource photo(Long id, Long photoId) {
        return photos.findById(photoId).filter(p -> p.getBusinessId().equals(id))
                .map(p -> storage.load(p.getFileName()))
                .orElseThrow(() -> BusinessException.notFound("PHOTO_NOT_FOUND"));
    }

    private BusinessDtos.BusinessDto toDto(Business b) {
        return mapper.toDto(b, reviews.averageRating(b.getId()), reviews.countByBusinessId(b.getId()),
                photos.findByBusinessId(b.getId()));
    }

    private Business load(Long id) {
        return businesses.findById(id).orElseThrow(() -> BusinessException.notFound("BUSINESS_NOT_FOUND"));
    }
}
