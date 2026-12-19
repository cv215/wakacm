package com.wakacm.tourism;

import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface TouristPlaceRepository extends JpaRepository<TouristPlace, Long> {
    Page<TouristPlace> findAllByOrderByName(Pageable pageable);

    @Query("select t from TouristPlace t where wk_plain(t.name) like concat('%', wk_plain(:text), '%') escape '!' order by t.name")
    List<TouristPlace> search(String text, Pageable pageable);

    List<TouristPlace> findByPhotoFileIsNotNullAndLatitudeBetweenAndLongitudeBetween(double south, double north,
                                                                                     double west, double east);
}
