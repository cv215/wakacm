package com.wakacm.proof;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LocationProofRepository extends JpaRepository<LocationProof, Long> {
    Optional<LocationProof> findByTokenHash(String tokenHash);

    List<LocationProof> findTop30ByUserIdOrderByIdDesc(Long userId);

    List<LocationProof> findByUserIdAndPhotoFileIsNotNull(Long userId);

    List<LocationProof> findTop200ByPhotoFileIsNotNullAndExpiresAtBefore(Instant now);
}
