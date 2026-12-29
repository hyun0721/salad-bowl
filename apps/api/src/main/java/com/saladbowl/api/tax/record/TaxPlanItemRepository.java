package com.saladbowl.api.tax.record;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

/** 계획 항목은 항상 소유한 연도 기록의 id와 함께 읽는다. id만으로 읽는 메서드(findById 등)를 서비스에서 쓰지 않는다. */
public interface TaxPlanItemRepository extends JpaRepository<TaxPlanItem, Long> {

    List<TaxPlanItem> findByRecordIdOrderByPlannedMonthAscIdAsc(long recordId);

    Optional<TaxPlanItem> findByIdAndRecordId(long id, long recordId);

    long countByRecordId(long recordId);

    @Query("select coalesce(sum(i.amount), 0) from TaxPlanItem i where i.recordId = :recordId")
    long sumAmount(@Param("recordId") long recordId);
}
