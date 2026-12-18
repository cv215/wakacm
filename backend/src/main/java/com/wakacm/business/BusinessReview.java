package com.wakacm.business;

import com.wakacm.common.BaseEntity;
import com.wakacm.user.User;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "business_reviews")
@Getter
@Setter
public class BusinessReview extends BaseEntity {
    private Long businessId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id")
    private User user;

    private int rating;
    private String comment;
}
