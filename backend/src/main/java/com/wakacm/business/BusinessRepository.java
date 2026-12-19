package com.wakacm.business;

import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface BusinessRepository extends JpaRepository<Business, Long> {
    @Query("select b from Business b where wk_plain(b.name) like concat('%', wk_plain(:text), '%') escape '!' order by b.name")
    List<Business> search(String text, Pageable pageable);

    @Query("""
            select b from Business b where (:category is null or b.category.code = :category)
            order by b.name""")
    Page<Business> list(String category, Pageable pageable);

    @Query("""
            select b from Business b where b.category.code = :category and b.latitude between :south and :north
              and b.longitude between :west and :east""")
    List<Business> findInBox(String category, double south, double west, double north, double east);

    List<Business> findByLatitudeBetweenAndLongitudeBetween(double south, double north, double west, double east);
}
