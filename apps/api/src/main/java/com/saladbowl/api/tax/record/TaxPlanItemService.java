package com.saladbowl.api.tax.record;

import com.saladbowl.api.tax.law.TaxLawVersion;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.CompleteRequest;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.DeductionCategory;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.PaymentMethod;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.PlanItemRequest;
import com.saladbowl.api.tax.record.TaxRecordDtos.CardView;
import com.saladbowl.api.tax.record.TaxRecordDtos.CashView;
import com.saladbowl.api.tax.record.TaxRecordDtos.TaxYearView;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.stream.Stream;

import static com.saladbowl.api.tax.record.TaxRecordService.invalid;
import static com.saladbowl.api.tax.record.TaxRecordService.requireRowVersion;

/**
 * 지출계획 항목. 모든 쓰기는 요청자의 연도 기록 행을 잠근 뒤 그 기록에 딸린 항목만 다룬다.
 * 그래서 남의 항목과 없는 항목은 같은 404이고, 동시에 추가해도 건수와 합계 상한을 넘지 않는다.
 */
@Service
public class TaxPlanItemService {

    private final TaxRecordService records;
    private final TaxPlanItemRepository items;
    private final Clock clock;

    public TaxPlanItemService(TaxRecordService records, TaxPlanItemRepository items, Clock clock) {
        this.records = records;
        this.items = items;
        this.clock = clock;
    }

    @Transactional
    public TaxYearView add(long userId, int year, PlanItemRequest request) {
        TaxYearRecord record = records.lockOwned(userId, year);
        if (items.countByRecordId(record.getId()) >= TaxPlanItemDtos.MAX_ITEMS) {
            throw invalid("planItems: 한 해에 " + TaxPlanItemDtos.MAX_ITEMS + "건까지만 저장할 수 있어요");
        }
        return save(userId, record, new TaxPlanItem(record.getId()), request);
    }

    @Transactional
    public TaxYearView update(long userId, int year, long itemId, PlanItemRequest request) {
        TaxYearRecord record = records.lockOwned(userId, year);
        TaxPlanItem item = requireItem(record, itemId);
        requireRowVersion(item.getRowVersion(), request.rowVersion());
        requireRemaining(item);
        return save(userId, record, item, request);
    }

    @Transactional
    public void delete(long userId, int year, long itemId, long rowVersion) {
        TaxPlanItem item = requireItem(records.lockOwned(userId, year), itemId);
        requireRowVersion(item.getRowVersion(), rowVersion);
        items.delete(item);
    }

    @Transactional
    public TaxYearView complete(long userId, int year, long itemId, CompleteRequest request) {
        TaxPlanItem item = requireItem(records.lockOwned(userId, year), itemId);
        requireRowVersion(item.getRowVersion(), request.rowVersion());
        requireRemaining(item);
        // 이미 정한 결제수단은 요청 값으로 바꾸지 않는다.
        PaymentMethod method = item.getPaymentMethod() == PaymentMethod.UNDECIDED && request.paymentMethod() != null
                ? request.paymentMethod() : item.getPaymentMethod();
        if (method == PaymentMethod.UNDECIDED && item.getDeductionCategory() == DeductionCategory.GENERAL) {
            throw invalid("paymentMethod: 무엇으로 결제했는지 골라 주세요");
        }
        item.complete(method, completionDate(year, item, records.get(userId, year)));
        items.saveAndFlush(item);
        return records.get(userId, year);
    }

    /** 완료를 되돌린다. 완료하면서 정한 결제수단은 그대로 두고, 바꾸려면 항목을 수정한다. */
    @Transactional
    public TaxYearView reopen(long userId, int year, long itemId, long rowVersion) {
        TaxPlanItem item = requireItem(records.lockOwned(userId, year), itemId);
        requireRowVersion(item.getRowVersion(), rowVersion);
        item.reopen();
        items.saveAndFlush(item);
        return records.get(userId, year);
    }

    private TaxYearView save(long userId, TaxYearRecord record, TaxPlanItem item, PlanItemRequest request) {
        int year = record.getTaxYear();
        if (request.deductionCategory() == DeductionCategory.TRANSIT && TaxLawVersion.algorithmVersionFor(year) >= 2) {
            throw invalid("deductionCategory: 2027년 귀속부터는 대중교통 구분이 없어요");
        }
        String major = text("categoryMajor", request.categoryMajor(), 100);
        if (major == null) {
            throw invalid("categoryMajor: 대분류를 골라 주세요");
        }
        item.edit(major, text("categoryMinor", request.categoryMinor(), 100),
                text("description", request.description(), 50), request.deductionCategory(),
                request.paymentMethod(), request.amount(), request.plannedMonth());
        items.saveAndFlush(item);
        if (items.sumAmount(record.getId()) > TaxRecordDtos.MAX_AMOUNT) {
            throw invalid("amount: 계획 합계가 9,999,999,999,999원을 넘어요");
        }
        return records.get(userId, year);
    }

    private TaxPlanItem requireItem(TaxYearRecord record, long itemId) {
        return items.findByIdAndRecordId(itemId, record.getId()).orElseThrow(TaxRecordService::notFound);
    }

    private static void requireRemaining(TaxPlanItem item) {
        if (item.getCompletedOn() != null) {
            throw invalid("completedOn: 이미 완료한 계획이에요. 되돌린 뒤 바꿔 주세요");
        }
    }

    /**
     * 완료한 날은 한국 시각의 오늘이다. 해가 바뀐 뒤 체크한 지난해 계획은 그해의 지출이므로 12월 31일로 둔다.
     * 그러지 않으면 입력자료 기준일(그해 안의 날짜)이 완료한 날을 따라잡지 못해 예상에서 영영 빠지지 않는다.
     * 예정한 달이 입력자료에 다 들어온 뒤에 체크하면("확인이 필요해요") 그 달에 쓴 것으로 보아 그 달 말일로 둔다.
     * 완료하는 순간에 정하므로 나중에 입력자료를 갱신해도 다른 완료 계획의 판정이 바뀌지 않는다.
     */
    private LocalDate completionDate(int year, TaxPlanItem item, TaxYearView view) {
        LocalDate today = LocalDate.now(clock.withZone(TaxRecordService.KST));
        if (today.getYear() < year) {
            throw invalid("completedOn: " + year + "년이 된 뒤에 완료할 수 있어요");
        }
        LocalDate date = today.getYear() > year ? LocalDate.of(year, 12, 31) : today;
        LocalDate monthEnd = YearMonth.of(year, item.getPlannedMonth()).atEndOfMonth();
        boolean covered = Stream.concat(view.cards().stream().map(CardView::asOfDate),
                Stream.ofNullable(view.cashReceipt()).map(CashView::asOfDate)).anyMatch(asOf -> !asOf.isBefore(monthEnd));
        return covered && monthEnd.isBefore(date) ? monthEnd : date;
    }

    private static String text(String field, String raw, int maxLength) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String value = raw.strip();
        if (value.length() > maxLength) {
            throw invalid(field + ": " + maxLength + "자까지 입력할 수 있어요");
        }
        if (value.indexOf('\0') >= 0) {
            throw invalid(field + ": NUL 문자는 사용할 수 없어요");
        }
        return value;
    }
}
