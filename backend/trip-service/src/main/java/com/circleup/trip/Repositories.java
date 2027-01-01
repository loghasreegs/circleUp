package com.circleup.trip;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

interface TripRepository extends JpaRepository<Trip, Long> {}

interface TripMemberRepository extends JpaRepository<TripMember, Long> {
    List<TripMember> findByTripIdOrderById(long tripId);
    List<TripMember> findByUserIdAndStatus(long userId, String status);
    Optional<TripMember> findByTripIdAndUserId(long tripId, long userId);
}

interface TripItemRepository extends JpaRepository<TripItem, Long> {
    List<TripItem> findByTripIdOrderByItemDateAscStartTimeAscIdAsc(long tripId);
}
