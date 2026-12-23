package com.wakacm.geography;

import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface NeighborhoodRepository extends JpaRepository<Neighborhood, Long> {
    List<Neighborhood> findByCityIdOrderByName(Long cityId);

    boolean existsByCityId(Long cityId);

    @Query("select n from Neighborhood n where wk_plain(n.name) like concat('%', wk_plain(:text), '%') escape '!' order by n.name")
    List<Neighborhood> search(String text, Pageable pageable);

    /** Rectangle lu par l'index GiST de PostGIS (colonne location). */
    @Query(nativeQuery = true, value = """
            SELECT n.* FROM neighborhoods n WHERE n.location && ST_MakeEnvelope(:west, :south, :east, :north, 4326)""")
    List<Neighborhood> findInBox(double south, double west, double north, double east, Pageable pageable);
}
