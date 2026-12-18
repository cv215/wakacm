package com.wakacm.business;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BusinessPhotoRepository extends JpaRepository<BusinessPhoto, Long> {
    List<BusinessPhoto> findByBusinessId(Long businessId);
}
