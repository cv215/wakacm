package com.wakacm.geography;

import com.wakacm.security.AppPrincipal;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class GeographyController {
    private final GeographyService service;

    @GetMapping("/api/v1/geography/regions")
    public List<GeographyDtos.RegionDto> regions() {
        return service.regions();
    }

    @GetMapping("/api/v1/geography/cities")
    public List<GeographyDtos.CityDto> cities(@RequestParam(required = false) Long regionId) {
        return service.cities(regionId);
    }

    @GetMapping("/api/v1/geography/neighborhoods")
    public List<GeographyDtos.NeighborhoodDto> neighborhoods(@RequestParam Long cityId) {
        return service.neighborhoods(cityId);
    }

    @PostMapping("/api/v1/admin/geography/cities")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('GEOGRAPHY_MANAGE')")
    public GeographyDtos.CityDto createCity(@AuthenticationPrincipal AppPrincipal me,
                                            @Valid @RequestBody GeographyDtos.SavePlace request) {
        return service.saveCity(me, null, request);
    }

    @PutMapping("/api/v1/admin/geography/cities/{id}")
    @PreAuthorize("hasAuthority('GEOGRAPHY_MANAGE')")
    public GeographyDtos.CityDto updateCity(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                                            @Valid @RequestBody GeographyDtos.SavePlace request) {
        return service.saveCity(me, id, request);
    }

    @DeleteMapping("/api/v1/admin/geography/cities/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('GEOGRAPHY_MANAGE')")
    public void deleteCity(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id) {
        service.deleteCity(me, id);
    }

    @PostMapping("/api/v1/admin/geography/neighborhoods")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('GEOGRAPHY_MANAGE')")
    public GeographyDtos.NeighborhoodDto createNeighborhood(@AuthenticationPrincipal AppPrincipal me,
                                                            @Valid @RequestBody GeographyDtos.SavePlace request) {
        return service.saveNeighborhood(me, null, request);
    }

    @PutMapping("/api/v1/admin/geography/neighborhoods/{id}")
    @PreAuthorize("hasAuthority('GEOGRAPHY_MANAGE')")
    public GeographyDtos.NeighborhoodDto updateNeighborhood(@AuthenticationPrincipal AppPrincipal me,
                                                            @PathVariable Long id,
                                                            @Valid @RequestBody GeographyDtos.SavePlace request) {
        return service.saveNeighborhood(me, id, request);
    }

    @DeleteMapping("/api/v1/admin/geography/neighborhoods/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('GEOGRAPHY_MANAGE')")
    public void deleteNeighborhood(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id) {
        service.deleteNeighborhood(me, id);
    }
}
