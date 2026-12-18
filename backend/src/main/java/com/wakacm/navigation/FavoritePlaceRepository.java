package com.wakacm.navigation;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FavoritePlaceRepository extends JpaRepository<FavoritePlace, Long> {
    List<FavoritePlace> findByUserIdOrderByLabel(Long userId);

    Optional<FavoritePlace> findByIdAndUserId(Long id, Long userId);

    boolean existsByUserIdAndLatitudeAndLongitude(Long userId, double latitude, double longitude);

    long countByUserId(Long userId);
}
