package com.wakacm.trip;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TripEventRepository extends JpaRepository<TripEvent, Long> {
    List<TripEvent> findByTripIdOrderById(Long tripId);
}
