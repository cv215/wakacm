package com.wakacm.geography;

import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface CityRepository extends JpaRepository<City, Long> {
    List<City> findAllByOrderByName();

    List<City> findByRegionIdOrderByName(Long regionId);

    @Query("select c from City c where wk_plain(c.name) like concat(wk_plain(:prefix), '%') escape '!' order by c.name")
    List<City> searchByPrefix(String prefix, Pageable pageable);
}
