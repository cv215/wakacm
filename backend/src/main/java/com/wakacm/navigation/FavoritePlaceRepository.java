package com.wakacm.navigation;

import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface FavoritePlaceRepository extends JpaRepository<FavoritePlace, Long> {
    List<FavoritePlace> findByUserIdOrderByLabel(Long userId);

    Optional<FavoritePlace> findByIdAndUserId(Long id, Long userId);

    boolean existsByUserIdAndLatitudeAndLongitude(Long userId, double latitude, double longitude);

    long countByUserId(Long userId);

    /** Favoris de la personne dont le nom ou le détail contient le texte, sans tenir compte des accents. */
    @Query("""
            select f from FavoritePlace f where f.userId = :userId
              and (wk_plain(f.label) like concat('%', wk_plain(:text), '%') escape '!'
                   or wk_plain(f.detail) like concat('%', wk_plain(:text), '%') escape '!')
            order by f.label""")
    List<FavoritePlace> search(Long userId, String text, Pageable pageable);
}
