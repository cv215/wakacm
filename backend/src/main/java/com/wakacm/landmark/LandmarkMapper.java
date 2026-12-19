package com.wakacm.landmark;

import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class LandmarkMapper {
    public LandmarkDtos.LandmarkDto toDto(Landmark l) {
        return new LandmarkDtos.LandmarkDto(l.getId(), l.getName(), List.copyOf(l.getLocalNames()),
                l.getCategory().getCode(), l.getDescription(), l.getCity(), l.getNeighborhood(), l.getSector(), l.address(),
                l.getLatitude(), l.getLongitude(), l.getStatus(), l.photoPath(), l.isPhotoChecked(), l.getAccuracyM(),
                l.getCreatedAt());
    }
}
