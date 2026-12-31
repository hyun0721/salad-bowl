package com.saladbowl.api.tax.record;

import com.saladbowl.api.tax.law.TaxLawDtos.RowVersionDeserializer;
import com.saladbowl.api.tax.record.TaxRecordDtos.WholeIntegerDeserializer;
import com.saladbowl.api.tax.record.TaxRecordDtos.WholeNumber;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import tools.jackson.databind.annotation.JsonDeserialize;

import java.time.LocalDate;
import java.util.List;

public final class TaxPlanItemDtos {

    public static final int MAX_ITEMS = 100;
    public static final int MAX_SHARED_GROUPS = 100;

    private TaxPlanItemDtos() {
    }

    /** 공제 구분. TRANSIT은 2026년 귀속까지만 쓴다. */
    public enum DeductionCategory { GENERAL, MARKET, TRANSIT, CULTURE }

    public enum PaymentMethod { UNDECIDED, CREDIT, DEBIT_CASH }

    /** 추가와 수정이 함께 쓴다. 수정에는 rowVersion이 필요하다. */
    public record PlanItemRequest(
            @NotNull String categoryMajor,
            String categoryMinor,
            String description,
            @NotNull DeductionCategory deductionCategory,
            @NotNull PaymentMethod paymentMethod,
            @NotNull @Min(1) @Max(TaxRecordDtos.MAX_AMOUNT) @WholeNumber Long amount,
            @NotNull @Min(1) @Max(12) @JsonDeserialize(using = WholeIntegerDeserializer.class) Integer plannedMonth,
            @WholeNumber Long rowVersion) {
    }

    /** 새 경로는 연도를 본문으로 받고 기록이 없어도 저장한다.
     * sharedGroupIds가 없으면 추가는 비공개, 수정은 기존 공유 그대로다. */
    public record OwnedPlanItemRequest(
            @NotNull String categoryMajor,
            String categoryMinor,
            String description,
            @NotNull DeductionCategory deductionCategory,
            @NotNull PaymentMethod paymentMethod,
            @NotNull @Min(1) @Max(TaxRecordDtos.MAX_AMOUNT) @WholeNumber Long amount,
            @NotNull @Min(1000) @Max(9999) @JsonDeserialize(using = WholeIntegerDeserializer.class) Integer plannedYear,
            @NotNull @Min(1) @Max(12) @JsonDeserialize(using = WholeIntegerDeserializer.class) Integer plannedMonth,
            @WholeNumber Long rowVersion,
            @Size(max = MAX_SHARED_GROUPS)
            @JsonDeserialize(contentUsing = RowVersionDeserializer.class) List<@NotNull Long> sharedGroupIds) {
        PlanItemRequest item() {
            return new PlanItemRequest(categoryMajor, categoryMinor, description, deductionCategory,
                    paymentMethod, amount, plannedMonth, rowVersion);
        }
    }

    /** paymentMethod는 미정이던 결제수단을 완료하면서 정할 때만 쓴다. 완료한 날짜는 서버가 정하므로 받지 않는다. */
    public record CompleteRequest(PaymentMethod paymentMethod, @NotNull @WholeNumber Long rowVersion) {
    }

    public record ReopenRequest(@NotNull @WholeNumber Long rowVersion) {
    }

    /** completedOn이 null이면 남은 계획이다. sharedGroupIds는 오름차순이다. */
    public record PlanItemView(long id, long rowVersion, String categoryMajor, String categoryMinor,
                               String description, DeductionCategory deductionCategory, PaymentMethod paymentMethod,
                               long amount, int plannedYear, int plannedMonth, LocalDate completedOn,
                               List<Long> sharedGroupIds) {
    }
}
