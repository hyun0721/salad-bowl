package com.saladbowl.api.tax.calc;

import com.saladbowl.api.tax.calc.PlanAllocator.PlanRow;
import com.saladbowl.api.tax.calc.PlanAllocator.Split;
import com.saladbowl.api.tax.record.SpendingTotals;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.DeductionCategory;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.PaymentMethod;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.PlanItemView;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;

/**
 * 계획 반영 예상과 항목별 추천. 예상 = 누계 + 남은 계획 + 아직 입력자료에 없는 완료한 계획이고, 미정인 금액은 추천대로 낸다고 본다.
 * 평소 생활비는 들어 있지 않다. 근로기간 밖의 달도 다른 자료처럼 입력한 그대로 더한다(D03).
 *
 * @param deduction       예상 사용액으로 계산한 결과
 * @param difference      미정인 금액을 지금까지의 결제수단 비율대로 쓸 때보다 늘어나는 소득공제액. 사용액이 없으면 비율도 없어 전부 신용카드로 쓸 때와 비교한다
 * @param completedAmount 완료했지만 입력자료에 아직 없어 예상에 넣은 금액
 * @param undecidedGeneral 결제수단이 미정인 일반 지출의 합
 * @param creditRoom      undecidedGeneral 가운데 신용카드로 써도 공제액이 줄지 않는 금액.
 *                        한도를 이미 채웠을 때처럼 어느 쪽으로 써도 같으면 전액이다
 * @param advice          남은 계획의 항목별 추천. 예정한 달 순서다
 */
public record PlanForecast(DeductionResult deduction, long difference, long completedAmount,
                           long undecidedGeneral, long creditRoom, List<ItemAdvice> advice) {

    public record ItemAdvice(long itemId, Advice code) {
    }

    public enum Advice {
        /** 결제수단을 이미 정했다. */
        DECIDED,
        /** 결제수단과 상관없이 공제율이 같은 구분이다. */
        METHOD_NEUTRAL,
        /** 구분은 결제수단에 따라 달라지지만 지금 계획에서는 전부 어느 쪽으로 써도 예상 공제액이 같다. */
        SAME_NOW,
        DEBIT_CASH,
        /** 신용카드 공제율이 더 높게 설정된 세법에서만 나온다. */
        CREDIT
    }

    /** 예정한 달이 지났는데 완료하지 않은 계획. 기준일까지의 지출은 입력자료에 있다고 보므로 예상에서 빼고 확인을 요청한다. */
    static boolean overdue(PlanItemView item, int year, LocalDate asOf) {
        return item.completedOn() == null && monthCovered(item, year, asOf);
    }

    /** 예상에 넣을 계획이 하나도 없으면 null이다. asOf는 가장 늦은 자료 기준일이고 자료가 없으면 null이다. */
    static PlanForecast of(int year, long totalSalary, int childCount, SpendingTotals totals,
                           List<PlanItemView> items, LocalDate asOf, TaxLawValues law) {
        List<PlanItemView> counted = items.stream().filter(i -> counted(i, year, asOf)).toList();
        if (counted.isEmpty()) {
            return null;
        }
        ByCategory<PlanRow> plan = toPlan(counted);
        DeductionResult allDebit = yearEnd(totalSalary, childCount, totals, plan, plan.map(row -> new Split(0, row.flexible(), 0)), law);
        DeductionResult allCredit = yearEnd(totalSalary, childCount, totals, plan, plan.map(row -> new Split(row.flexible(), 0, 0)), law);
        DeductionResult byRatio = yearEnd(totalSalary, childCount, totals, plan,
                PlanAllocator.currentPlan(totals, plan), law);
        boolean creditWins = allCredit.amount() > allDebit.amount();
        Advice undecided = allCredit.amount() == allDebit.amount() ? Advice.SAME_NOW
                : creditWins ? Advice.CREDIT : Advice.DEBIT_CASH;

        long undecidedGeneral = plan.general().flexible();
        long room = Math.max(0, allDebit.threshold() - allDebit.credit());
        List<ItemAdvice> advice = counted.stream().filter(i -> i.completedOn() == null)
                .map(i -> new ItemAdvice(i.id(), !dependsOnMethod(i.deductionCategory(), totalSalary, law) ? Advice.METHOD_NEUTRAL
                        : i.paymentMethod() != PaymentMethod.UNDECIDED ? Advice.DECIDED : undecided)).toList();
        DeductionResult best = creditWins ? allCredit : allDebit;
        return new PlanForecast(best, best.amount() - byRatio.amount(),
                counted.stream().filter(i -> i.completedOn() != null).mapToLong(PlanItemView::amount).sum(),
                undecidedGeneral, undecided == Advice.DEBIT_CASH ? Math.min(undecidedGeneral, room) : undecidedGeneral,
                advice);
    }

    /**
     * 남은 계획은 예정한 달이 기준일 안에 다 지나기 전까지, 완료한 계획은 기준일이 완료한 날에 이르기 전까지 센다.
     * 예정한 달이 자료에 다 들어온 뒤에 완료한 계획은 저장할 때 완료한 날을 그 달 말일로 두어 여기서 빠진다.
     */
    private static boolean counted(PlanItemView item, int year, LocalDate asOf) {
        return item.completedOn() == null ? !monthCovered(item, year, asOf)
                : asOf == null || item.completedOn().isAfter(asOf);
    }

    private static boolean monthCovered(PlanItemView item, int year, LocalDate asOf) {
        return asOf != null && !YearMonth.of(year, item.plannedMonth()).atEndOfMonth().isAfter(asOf);
    }

    private static boolean dependsOnMethod(DeductionCategory category, long totalSalary, TaxLawValues law) {
        return switch (category) {
            case GENERAL -> true;
            case CULTURE -> law.cultureByMethod(totalSalary);
            case TRANSIT -> law.transitByMethod();
            case MARKET -> false;
        };
    }

    private static ByCategory<PlanRow> toPlan(List<PlanItemView> items) {
        return new ByCategory<>(row(items, DeductionCategory.GENERAL), row(items, DeductionCategory.MARKET),
                row(items, DeductionCategory.TRANSIT), row(items, DeductionCategory.CULTURE));
    }

    private static PlanRow row(List<PlanItemView> items, DeductionCategory category) {
        return new PlanRow(sum(items, category, PaymentMethod.CREDIT), sum(items, category, PaymentMethod.DEBIT_CASH),
                sum(items, category, PaymentMethod.UNDECIDED));
    }

    private static long sum(List<PlanItemView> items, DeductionCategory category, PaymentMethod method) {
        return items.stream().filter(i -> i.deductionCategory() == category && i.paymentMethod() == method)
                .mapToLong(PlanItemView::amount).sum();
    }

    /** 미정인 금액을 split대로 냈을 때의 연말 결과. */
    private static DeductionResult yearEnd(long totalSalary, int childCount, SpendingTotals t,
                                           ByCategory<PlanRow> plan, ByCategory<Split> split, TaxLawValues law) {
        return DeductionCalculator.calculate(totalSalary, childCount, new SpendingTotals(
                t.creditGeneral() + plan.general().creditFixed() + split.general().credit(),
                t.creditMarket() + plan.market().creditFixed() + split.market().credit(),
                t.creditTransit() + plan.transit().creditFixed() + split.transit().credit(),
                t.creditCulture() + plan.culture().creditFixed() + split.culture().credit(),
                t.debitGeneral() + plan.general().debitFixed() + split.general().debit(),
                t.debitMarket() + plan.market().debitFixed() + split.market().debit(),
                t.debitTransit() + plan.transit().debitFixed() + split.transit().debit(),
                t.debitCulture() + plan.culture().debitFixed() + split.culture().debit(),
                t.cashGeneral() + split.general().cash(), t.cashMarket() + split.market().cash(),
                t.cashTransit() + split.transit().cash(), t.cashCulture() + split.culture().cash()), law);
    }
}
