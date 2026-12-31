package com.saladbowl.api.tax.record;

import com.saladbowl.api.tax.record.TaxPlanItemDtos.DeductionCategory;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.PaymentMethod;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.PlanItemView;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.time.LocalDate;

/** 지출계획 항목 한 건. 완료한 날짜가 없으면 남은 계획이다. */
@Entity
@Table(name = "tax_plan_items")
public class TaxPlanItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "record_id", nullable = false, updatable = false)
    private long recordId;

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

    protected TaxPlanItem() {
    }

    TaxPlanItem(long recordId) {
        this.recordId = recordId;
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

    PlanItemView toView() {
        return new PlanItemView(id, rowVersion, categoryMajor, categoryMinor, description, deductionCategory,
                paymentMethod, amount, plannedMonth, completedOn);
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

    public LocalDate getCompletedOn() {
        return completedOn;
    }

    public long getRowVersion() {
        return rowVersion;
    }
}
