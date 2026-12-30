package com.saladbowl.api.transaction;

import com.saladbowl.api.transaction.TransactionDtos.TransactionView;

import java.util.List;

/** 조회 결과에 적용하는 화면 필터·정렬. 비어 있는 목록과 null인 spending은 거르지 않는다. */
public record TransactionQuery(List<Exclude> excludes, List<TransactionType> types, TransactionSort sort,
                               Spending spending) {

    public record Exclude(TransactionType type, String major, String minor) {
    }

    /** 추이·요약의 분류 조각 하나. minor가 null이면 대분류 전체다. */
    public record Spending(String major, String minor) {

        /** 분류 합계에 들어가는 거래: 원화 지출(환불 포함)이고 표시 분류의 라벨이 같다. */
        boolean matches(LedgerTransaction tx) {
            return SummaryService.SUMMARY_CURRENCY.equals(tx.getCurrency())
                    && tx.displayType() == TransactionType.EXPENSE
                    && SummaryService.majorLabel(tx).equals(major)
                    && (minor == null || SummaryService.minorLabel(tx).equals(minor));
        }
    }

    public TransactionQuery(List<Exclude> excludes, List<TransactionType> types, TransactionSort sort) {
        this(excludes, types, sort, null);
    }

    public TransactionQuery {
        excludes = excludes == null ? List.of() : List.copyOf(excludes);
        types = types == null ? List.of() : List.copyOf(types);
        sort = sort == null ? TransactionSort.DATE_DESC : sort;
    }

    /** 빈 분류의 라벨과 통화는 화면용 값으로 바꾸기 전에 판정한다. */
    public List<LedgerTransaction> select(List<LedgerTransaction> transactions) {
        return spending == null ? transactions : transactions.stream().filter(spending::matches).toList();
    }

    public List<TransactionView> apply(List<TransactionView> views) {
        return views.stream()
                .filter(tx -> types.isEmpty() || types.contains(tx.type()))
                .filter(tx -> excludes.stream().noneMatch(exclude -> exclude.type() == tx.type()
                        && exclude.major().equals(tx.categoryMajor())
                        && (exclude.minor() == null || exclude.minor().equals(tx.categoryMinor()))))
                .sorted(sort.comparator())
                .toList();
    }
}
