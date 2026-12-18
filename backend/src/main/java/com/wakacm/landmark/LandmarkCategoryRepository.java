package com.wakacm.landmark;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface LandmarkCategoryRepository extends JpaRepository<LandmarkCategory, Long> {
    Optional<LandmarkCategory> findByCode(String code);

    /** Verrou commun aux enregistrements de lieux : deux personnes ne prennent pas le même point au même instant. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from LandmarkCategory c where c.code = 'OTHER'")
    Optional<LandmarkCategory> lockForPlaces();
}
