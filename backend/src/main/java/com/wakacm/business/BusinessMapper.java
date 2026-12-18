package com.wakacm.business;

import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class BusinessMapper {
    public BusinessDtos.BusinessDto toDto(Business b, Double rating, long reviewCount, List<BusinessPhoto> photos) {
        return new BusinessDtos.BusinessDto(b.getId(), b.getCategory().getCode(), b.getName(), b.getDescription(),
                b.getAddress(), b.getCity(), b.getPhone(), b.getOpeningHours(), b.getServices(), b.getLatitude(),
                b.getLongitude(), rating == null ? null : Math.round(rating * 10) / 10.0, reviewCount,
                photos.stream().map(BusinessPhoto::getId).toList());
    }

    public BusinessDtos.ReviewDto toDto(BusinessReview r, Long viewerId) {
        return new BusinessDtos.ReviewDto(r.getUser().getFirstName(), r.getRating(), r.getComment(), r.getCreatedAt(),
                r.getUser().getId().equals(viewerId));
    }
}
