package com.saladbowl.api.tax.record;

import com.saladbowl.api.common.ApiException;
import com.saladbowl.api.common.ErrorCode;
import com.saladbowl.api.tax.law.TaxLawVersion;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.CompleteRequest;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.DeductionCategory;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.PaymentMethod;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.PlanItemRequest;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.OwnedPlanItemRequest;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.PlanItemView;
import com.saladbowl.api.tax.record.TaxRecordDtos.CardView;
import com.saladbowl.api.tax.record.TaxRecordDtos.CashView;
import com.saladbowl.api.tax.record.TaxRecordDtos.TaxYearView;
import org.springframework.stereotype.Service;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.HashSet;
import java.util.List;
import java.util.stream.Stream;

import static com.saladbowl.api.tax.record.TaxRecordService.invalid;
import static com.saladbowl.api.tax.record.TaxRecordService.requireRowVersion;

/**
 * 지출계획 항목. 소유자 행 잠금으로 기록이 없는 해의 계획과 건수·합계 상한을 보호한다.
 */
@Service
public class TaxPlanItemService {

    private final TaxRecordService records;
    private final TaxPlanItemRepository items;
    private final Clock clock;
    private final JdbcTemplate jdbc;

    public TaxPlanItemService(TaxRecordService records, TaxPlanItemRepository items, Clock clock, JdbcTemplate jdbc) {
        this.records = records;
        this.items = items;
        this.clock = clock;
        this.jdbc = jdbc;
    }

    @Transactional
    public TaxYearView add(long userId, int year, PlanItemRequest request) {
        lockOwner(userId);
        records.lockOwned(userId, year);
        requireLegacyCategory(year, request.deductionCategory());
        save(userId, year, new TaxPlanItem(userId, year), request, null);
        return records.get(userId, year);
    }

    @Transactional
    public TaxYearView update(long userId, int year, long itemId, PlanItemRequest request) {
        lockOwner(userId);
        records.lockOwned(userId, year);
        TaxPlanItem item = requireItem(userId, year, itemId);
        requireRowVersion(item.getRowVersion(), request.rowVersion());
        requireRemaining(item);
        requireLegacyCategory(year, request.deductionCategory());
        save(userId, year, item, request, null);
        return records.get(userId, year);
    }

    @Transactional
    public void delete(long userId, int year, long itemId, long rowVersion) {
        lockOwner(userId);
        records.lockOwned(userId, year);
        deleteItem(requireItem(userId, year, itemId), rowVersion);
    }

    private void deleteItem(TaxPlanItem item, long rowVersion) {
        requireRowVersion(item.getRowVersion(), rowVersion);
        items.delete(item);
    }

    @Transactional
    public TaxYearView complete(long userId, int year, long itemId, CompleteRequest request) {
        lockOwner(userId);
        records.lockOwned(userId, year);
        completeItem(userId, year, requireItem(userId, year, itemId), request);
        return records.get(userId, year);
    }

    private PlanItemView completeItem(long userId, int year, TaxPlanItem item, CompleteRequest request) {
        requireRowVersion(item.getRowVersion(), request.rowVersion());
        requireRemaining(item);
        // 이미 정한 결제수단은 요청 값으로 바꾸지 않는다.
        PaymentMethod method = item.getPaymentMethod() == PaymentMethod.UNDECIDED && request.paymentMethod() != null
                ? request.paymentMethod() : item.getPaymentMethod();
        if (method == PaymentMethod.UNDECIDED && item.getDeductionCategory() == DeductionCategory.GENERAL) {
            throw invalid("paymentMethod: 무엇으로 결제했는지 골라 주세요");
        }
        TaxYearView view = records.findOwned(userId, year).map(r -> records.get(userId, year)).orElse(null);
        item.complete(method, completionDate(year, item, view));
        items.saveAndFlush(item);
        return item.toView();
    }

    /** 완료를 되돌린다. 완료하면서 정한 결제수단은 그대로 두고, 바꾸려면 항목을 수정한다. */
    @Transactional
    public TaxYearView reopen(long userId, int year, long itemId, long rowVersion) {
        lockOwner(userId);
        records.lockOwned(userId, year);
        reopenItem(requireItem(userId, year, itemId), rowVersion);
        return records.get(userId, year);
    }

    private PlanItemView reopenItem(TaxPlanItem item, long rowVersion) {
        requireRowVersion(item.getRowVersion(), rowVersion);
        item.reopen();
        items.saveAndFlush(item);
        return item.toView();
    }

    @Transactional(readOnly = true)
    public List<PlanItemView> list(long userId, int year) {
        return items.findByOwnerIdAndPlannedYearOrderByPlannedMonthAscIdAsc(userId, year).stream()
                .map(TaxPlanItem::toView).toList();
    }

    @Transactional
    public PlanItemView addOwned(long userId, OwnedPlanItemRequest request) {
        lockOwner(userId);
        lockYearIfPresent(userId, request.plannedYear());
        requireAllowedMonth(request.plannedYear(), request.plannedMonth());
        return save(userId, request.plannedYear(), new TaxPlanItem(userId, request.plannedYear()),
                normalizeCategory(request.plannedYear(), request.item()), request.sharedGroupIds());
    }

    @Transactional
    public PlanItemView updateOwned(long userId, long itemId, OwnedPlanItemRequest request) {
        lockOwner(userId);
        TaxPlanItem item = requireItem(userId, itemId);
        lockYearIfPresent(userId, item.getPlannedYear());
        if (request.plannedYear() != item.getPlannedYear()) {
            lockYearIfPresent(userId, request.plannedYear());
        }
        requireRowVersion(item.getRowVersion(), request.rowVersion());
        requireRemaining(item);
        boolean changedMonth = request.plannedYear() != item.getPlannedYear()
                || request.plannedMonth() != item.getPlannedMonth();
        if (changedMonth) {
            requireAllowedMonth(request.plannedYear(), request.plannedMonth());
        }
        return save(userId, request.plannedYear(), item, normalizeCategory(request.plannedYear(), request.item()),
                request.sharedGroupIds());
    }

    @Transactional
    public void deleteOwned(long userId, long itemId, long rowVersion) {
        lockOwner(userId);
        TaxPlanItem item = requireItem(userId, itemId);
        lockYearIfPresent(userId, item.getPlannedYear());
        deleteItem(item, rowVersion);
    }

    @Transactional
    public PlanItemView completeOwned(long userId, long itemId, CompleteRequest request) {
        lockOwner(userId);
        TaxPlanItem item = requireItem(userId, itemId);
        lockYearIfPresent(userId, item.getPlannedYear());
        return completeItem(userId, item.getPlannedYear(), item, request);
    }

    @Transactional
    public PlanItemView reopenOwned(long userId, long itemId, long rowVersion) {
        lockOwner(userId);
        TaxPlanItem item = requireItem(userId, itemId);
        lockYearIfPresent(userId, item.getPlannedYear());
        return reopenItem(item, rowVersion);
    }

    /** sharedGroupIds가 null이면 공유를 건드리지 않는다. */
    private PlanItemView save(long userId, int year, TaxPlanItem item, PlanItemRequest request,
                              List<Long> sharedGroupIds) {
        boolean checkCount = item.isNew() || item.getPlannedYear() != year;
        String major = text("categoryMajor", request.categoryMajor(), 100);
        if (major == null) {
            throw invalid("categoryMajor: 대분류를 골라 주세요");
        }
        item.moveTo(year);
        item.edit(major, text("categoryMinor", request.categoryMinor(), 100),
                text("description", request.description(), 50), request.deductionCategory(),
                request.paymentMethod(), request.amount(), request.plannedMonth());
        if (sharedGroupIds != null) {
            requireMemberOf(userId, sharedGroupIds);
            item.shareWith(sharedGroupIds);
        }
        items.saveAndFlush(item);
        if (checkCount && items.countByOwnerIdAndPlannedYear(userId, year) > TaxPlanItemDtos.MAX_ITEMS) {
            throw invalid("planItems: 한 해에 " + TaxPlanItemDtos.MAX_ITEMS + "건까지만 저장할 수 있어요");
        }
        if (items.sumAmount(userId, year) > TaxRecordDtos.MAX_AMOUNT) {
            throw invalid("amount: 계획 합계가 9,999,999,999,999원을 넘어요");
        }
        return item.toView();
    }

    /** 멤버십 행을 잠가, 저장하는 사이의 탈퇴·추방이 커밋 뒤로 밀리게 한다. 없는 그룹과 남의 그룹은 같은 404다. */
    private void requireMemberOf(long userId, List<Long> groupIds) {
        if (groupIds.isEmpty()) {
            return;
        }
        List<Long> mine = jdbc.queryForList(
                "SELECT group_id FROM group_members WHERE user_id = ? FOR KEY SHARE", Long.class, userId);
        if (!new HashSet<>(mine).containsAll(groupIds)) {
            throw new ApiException(ErrorCode.NOT_FOUND, "group not found");
        }
    }

    private static boolean transitUnavailable(int year, DeductionCategory category) {
        return category == DeductionCategory.TRANSIT && TaxLawVersion.algorithmVersionFor(year) >= 2;
    }

    private static void requireLegacyCategory(int year, DeductionCategory category) {
        if (transitUnavailable(year, category)) {
            throw invalid("deductionCategory: 2027년 귀속부터는 대중교통 구분이 없어요");
        }
    }

    private static PlanItemRequest normalizeCategory(int year, PlanItemRequest request) {
        if (!transitUnavailable(year, request.deductionCategory())) {
            return request;
        }
        return new PlanItemRequest(request.categoryMajor(), request.categoryMinor(), request.description(),
                DeductionCategory.GENERAL, request.paymentMethod(), request.amount(), request.plannedMonth(),
                request.rowVersion());
    }

    private void requireAllowedMonth(int year, int month) {
        YearMonth chosen = YearMonth.of(year, month);
        YearMonth now = YearMonth.now(clock.withZone(TaxRecordService.KST));
        if (chosen.isBefore(now) || chosen.isAfter(YearMonth.of(now.getYear() + 1, 12))) {
            throw invalid("plannedMonth: 이번 달부터 다음 해 12월까지만 고를 수 있어요");
        }
    }

    private TaxPlanItem requireItem(long userId, int year, long itemId) {
        TaxPlanItem item = requireItem(userId, itemId);
        if (item.getPlannedYear() != year) {
            throw TaxRecordService.notFound();
        }
        return item;
    }

    private TaxPlanItem requireItem(long userId, long itemId) {
        return items.findByIdAndOwnerId(itemId, userId).orElseThrow(TaxRecordService::notFound);
    }

    private void lockOwner(long userId) {
        // 잠금 순서는 늘 소유자 → 연도 기록이다. 입력자료 저장은 연도 기록만 잠근다.
        if (jdbc.queryForList("SELECT id FROM users WHERE id = ? FOR NO KEY UPDATE", Long.class, userId).isEmpty()) {
            throw TaxRecordService.notFound();
        }
    }

    private void lockYearIfPresent(long userId, int year) {
        records.lockOwnedIfPresent(userId, year);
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
        boolean covered = view != null && Stream.concat(view.cards().stream().map(CardView::asOfDate),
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
