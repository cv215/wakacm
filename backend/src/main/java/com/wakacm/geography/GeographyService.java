package com.wakacm.geography;

import com.wakacm.administration.AdminLogService;
import com.wakacm.common.GeoUtils;
import com.wakacm.exception.BusinessException;
import com.wakacm.security.AppPrincipal;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class GeographyService {
    private final RegionRepository regions;
    private final DepartmentRepository departments;
    private final CityRepository cities;
    private final NeighborhoodRepository neighborhoods;
    private final AdminLogService adminLog;

    @Transactional(readOnly = true)
    public List<GeographyDtos.RegionDto> regions() {
        return regions.findAll().stream().map(r -> new GeographyDtos.RegionDto(r.getId(), r.getName(), r.getCapital(),
                departments.findByRegionIdOrderByName(r.getId()).stream().map(Department::getName).toList())).toList();
    }

    @Transactional(readOnly = true)
    public List<GeographyDtos.CityDto> cities(Long regionId) {
        return (regionId == null ? cities.findAllByOrderByName() : cities.findByRegionIdOrderByName(regionId))
                .stream().map(this::toDto).toList();
    }

    @Transactional(readOnly = true)
    public List<GeographyDtos.NeighborhoodDto> neighborhoods(Long cityId) {
        return neighborhoods.findByCityIdOrderByName(cityId).stream().map(this::toDto).toList();
    }

    @Transactional
    public GeographyDtos.CityDto saveCity(AppPrincipal actor, Long id, GeographyDtos.SavePlace request) {
        requireInCameroon(request);
        City city = id == null ? new City()
                : cities.findById(id).orElseThrow(() -> BusinessException.notFound("CITY_NOT_FOUND"));
        if (!regions.existsById(request.parentId())) {
            throw BusinessException.badRequest("REGION_NOT_FOUND");
        }
        city.setRegionId(request.parentId());
        city.setName(request.name().trim());
        city.setLatitude(request.lat());
        city.setLongitude(request.lon());
        cities.saveAndFlush(city);
        adminLog.record(actor, id == null ? "CITY_CREATED" : "CITY_UPDATED", "city:" + city.getId(), city.getName());
        return toDto(city);
    }

    @Transactional
    public void deleteCity(AppPrincipal actor, Long id) {
        City city = cities.findById(id).orElseThrow(() -> BusinessException.notFound("CITY_NOT_FOUND"));
        if (neighborhoods.existsByCityId(id)) {
            throw BusinessException.conflict("CITY_HAS_NEIGHBORHOODS");
        }
        cities.delete(city);
        adminLog.record(actor, "CITY_DELETED", "city:" + id, city.getName());
    }

    @Transactional
    public GeographyDtos.NeighborhoodDto saveNeighborhood(AppPrincipal actor, Long id,
                                                          GeographyDtos.SavePlace request) {
        requireInCameroon(request);
        Neighborhood n = id == null ? new Neighborhood() : neighborhoods.findById(id)
                .orElseThrow(() -> BusinessException.notFound("NEIGHBORHOOD_NOT_FOUND"));
        if (!cities.existsById(request.parentId())) {
            throw BusinessException.badRequest("CITY_NOT_FOUND");
        }
        n.setCityId(request.parentId());
        n.setName(request.name().trim());
        n.setLatitude(request.lat());
        n.setLongitude(request.lon());
        neighborhoods.saveAndFlush(n);
        adminLog.record(actor, id == null ? "NEIGHBORHOOD_CREATED" : "NEIGHBORHOOD_UPDATED",
                "neighborhood:" + n.getId(), n.getName());
        return toDto(n);
    }

    @Transactional
    public void deleteNeighborhood(AppPrincipal actor, Long id) {
        Neighborhood n = neighborhoods.findById(id)
                .orElseThrow(() -> BusinessException.notFound("NEIGHBORHOOD_NOT_FOUND"));
        neighborhoods.delete(n);
        adminLog.record(actor, "NEIGHBORHOOD_DELETED", "neighborhood:" + id, n.getName());
    }

    private void requireInCameroon(GeographyDtos.SavePlace request) {
        if (!GeoUtils.CAMEROON.contains(request.lat(), request.lon())) {
            throw BusinessException.badRequest("OUTSIDE_COVERAGE");
        }
    }

    private GeographyDtos.CityDto toDto(City c) {
        return new GeographyDtos.CityDto(c.getId(), c.getRegionId(), c.getName(), c.getLatitude(), c.getLongitude());
    }

    private GeographyDtos.NeighborhoodDto toDto(Neighborhood n) {
        return new GeographyDtos.NeighborhoodDto(n.getId(), n.getCityId(), n.getName(), n.getLatitude(),
                n.getLongitude());
    }
}
