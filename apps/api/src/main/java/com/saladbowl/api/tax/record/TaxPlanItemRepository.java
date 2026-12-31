package com.saladbowl.api.tax.record;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

/** 계획 항목은 항상 소유 회원 조건으로 읽는다. id만으로 읽지 않는다. */
public interface TaxPlanItemRepository extends JpaRepository<TaxPlanItem, Long> {

    List<TaxPlanItem> findByOwnerIdAndPlannedYearOrderByPlannedMonthAscIdAsc(long ownerId, int plannedYear);

    Optional<TaxPlanItem> findByIdAndOwnerId(long id, long ownerId);

    long countByOwnerIdAndPlannedYear(long ownerId, int plannedYear);

    @Query("select coalesce(sum(i.amount), 0) from TaxPlanItem i where i.ownerId = :ownerId and i.plannedYear = :plannedYear")
    long sumAmount(@Param("ownerId") long ownerId, @Param("plannedYear") int plannedYear);
}
