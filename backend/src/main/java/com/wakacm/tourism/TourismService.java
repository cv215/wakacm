package com.wakacm.tourism;

import com.wakacm.administration.AdminLogService;
import com.wakacm.common.FileStorage;
import com.wakacm.common.GeoUtils;
import com.wakacm.common.PageResponse;
import com.wakacm.exception.BusinessException;
import com.wakacm.security.AppPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

@Service
@RequiredArgsConstructor
public class TourismService {
    private final TouristPlaceRepository places;
    private final FileStorage storage;
    private final AdminLogService adminLog;

    @Transactional(readOnly = true)
    public PageResponse<TourismDtos.TouristPlaceDto> list(int page, int size) {
        return PageResponse.of(places.findAllByOrderByName(PageResponse.request(page, size)), this::toDto);
    }

    @Transactional
    public TourismDtos.TouristPlaceDto save(AppPrincipal actor, Long id, TourismDtos.SaveTouristPlace request) {
        if (!GeoUtils.CAMEROON.contains(request.lat(), request.lon())) {
            throw BusinessException.badRequest("OUTSIDE_COVERAGE");
        }
        TouristPlace place = id == null ? new TouristPlace() : load(id);
        place.setName(request.name().trim());
        place.setDescription(request.description());
        place.setCity(request.city());
        place.setLatitude(request.lat());
        place.setLongitude(request.lon());
        places.save(place);
        adminLog.record(actor, id == null ? "TOURISM_CREATED" : "TOURISM_UPDATED", "tourism:" + place.getId(),
                place.getName());
        return toDto(place);
    }

    @Transactional
    public TourismDtos.TouristPlaceDto setPhoto(AppPrincipal actor, Long id, MultipartFile file) {
        TouristPlace place = load(id);
        String previous = place.getPhotoFile();
        place.setPhotoFile(storage.storeImage(file));
        if (previous != null) {
            storage.delete(previous);
        }
        adminLog.record(actor, "TOURISM_PHOTO_UPDATED", "tourism:" + id, place.getName());
        return toDto(place);
    }

    @Transactional
    public void delete(AppPrincipal actor, Long id) {
        TouristPlace place = load(id);
        if (place.getPhotoFile() != null) {
            storage.delete(place.getPhotoFile());
        }
        places.delete(place);
        adminLog.record(actor, "TOURISM_DELETED", "tourism:" + id, place.getName());
    }

    @Transactional(readOnly = true)
    public Resource photo(Long id) {
        TouristPlace place = load(id);
        if (place.getPhotoFile() == null) {
            throw BusinessException.notFound("PHOTO_NOT_FOUND");
        }
        return storage.load(place.getPhotoFile());
    }

    private TouristPlace load(Long id) {
        return places.findById(id).orElseThrow(() -> BusinessException.notFound("TOURIST_PLACE_NOT_FOUND"));
    }

    private TourismDtos.TouristPlaceDto toDto(TouristPlace t) {
        return new TourismDtos.TouristPlaceDto(t.getId(), t.getName(), t.getDescription(), t.getCity(),
                t.getLatitude(), t.getLongitude(), t.getPhotoFile() != null);
    }
}
