package com.saladbowl.api.tax.record;

import com.saladbowl.api.tax.record.TaxPlanItemDtos.DeductionCategory;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.PaymentMethod;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.PlanItemView;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Embeddable;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.BatchSize;

import java.time.LocalDate;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** 지출계획 항목 한 건. 완료한 날짜가 없으면 남은 계획이다. */
@Entity
@Table(name = "tax_plan_items")
public class TaxPlanItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "owner_id", nullable = false, updatable = false)
    private long ownerId;

    @Column(name = "planned_year", nullable = false)
    private int plannedYear;

    @Column(name = "category_major", nullable = false, length = 100)
    private String categoryMajor;

    @Column(name = "category_minor", length = 100)
    private String categoryMinor;

    @Column(length = 50)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(name = "deduction_category", nullable = false, length = 10)
    private DeductionCategory deductionCategory;

    @Enumerated(EnumType.STRING)
    @Column(name = "payment_method", nullable = false, length = 10)
    private PaymentMethod paymentMethod;

    @Column(nullable = false)
    private long amount;

    @Column(name = "planned_month", nullable = false)
    private int plannedMonth;

    @Column(name = "completed_on")
    private LocalDate completedOn;

    @Version
    @Column(name = "row_version", nullable = false)
    private long rowVersion;

    // 이 컬렉션이 바뀌면 rowVersion도 함께 오른다. 그대로인 행은 다시 쓰지 않아 shared_at이 남는다.
    // BatchSize: 목록을 읽을 때 계획마다 쿼리하지 않는다.
    @ElementCollection
    @CollectionTable(name = "plan_shares", joinColumns = @JoinColumn(name = "plan_item_id"))
    @BatchSize(size = TaxPlanItemDtos.MAX_ITEMS)
    private Set<Share> shares = new HashSet<>();

    /** ownerId는 DB가 남의 계획·속하지 않은 그룹을 거절하는 데 쓴다. shared_at은 DB 기본값이다. */
    @Embeddable
    record Share(@Column(name = "group_id", nullable = false) long groupId,
                 @Column(name = "owner_id", nullable = false) long ownerId) {
    }

    protected TaxPlanItem() {
    }

    TaxPlanItem(long ownerId, int plannedYear) {
        this.ownerId = ownerId;
        this.plannedYear = plannedYear;
    }

    void edit(String categoryMajor, String categoryMinor, String description, DeductionCategory deductionCategory,
              PaymentMethod paymentMethod, long amount, int plannedMonth) {
        this.categoryMajor = categoryMajor;
        this.categoryMinor = categoryMinor;
        this.description = description;
        this.deductionCategory = deductionCategory;
        this.paymentMethod = paymentMethod;
        this.amount = amount;
        this.plannedMonth = plannedMonth;
    }

    void complete(PaymentMethod paymentMethod, LocalDate completedOn) {
        this.paymentMethod = paymentMethod;
        this.completedOn = completedOn;
    }

    void reopen() {
        completedOn = null;
    }

    void moveTo(int year) {
        plannedYear = year;
    }

    void shareWith(Collection<Long> groupIds) {
        List<Share> next = groupIds.stream().map(groupId -> new Share(groupId, ownerId)).toList();
        shares.retainAll(next);
        shares.addAll(next);
    }

    PlanItemView toView() {
        return new PlanItemView(id, rowVersion, categoryMajor, categoryMinor, description, deductionCategory,
                paymentMethod, amount, plannedYear, plannedMonth, completedOn,
                shares.stream().map(Share::groupId).sorted().toList());
    }

    public DeductionCategory getDeductionCategory() {
        return deductionCategory;
    }

    public PaymentMethod getPaymentMethod() {
        return paymentMethod;
    }

    public int getPlannedMonth() {
        return plannedMonth;
    }

    public int getPlannedYear() {
        return plannedYear;
    }

    boolean isNew() {
        return id == null;
    }

    public LocalDate getCompletedOn() {
        return completedOn;
    }

    public long getRowVersion() {
        return rowVersion;
    }
}
