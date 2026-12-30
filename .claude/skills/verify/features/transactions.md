# Transactions

Transactions (`/transactions`, heading `거래 목록`) lists my transactions or a group member's shared ones, with search, a detail panel for editing category, memo, and hidden, and a manual add form opened by the `+ 추가` button (accessible name `거래 추가`).

## Sub-features

- `tx-scope` uses the `범위` segmented control: `내 거래` or `그룹 거래` (disabled with no group), plus a `멤버` select for group scope.
- `tx-period` uses the button named `조회 기간, 2026년 11월` between the arrows. It opens `조회 기간` (`1개월/3개월/6개월/12개월/직접`, `시작 월`, `끝 월`, `적용`). The menu always starts at last month.
- `tx-search` uses the `검색` field to filter by description or category.
- `tx-detail` opens a panel named after the transaction description when you click a row (`거래 상세`).
- `tx-add` uses the button named `거래 추가` (visible text `추가`) to open the panel `거래 추가 (수동)`. Fields run 타입 (`지출 | 수입 | 이체(출금)` segments), 금액, 내용, side-by-side 대분류/소분류 Selects, 일시, 결제수단, 메모. 일시 starts at the device's local minute when the form opens and keeps any change. Only existing categories can be selected; custom category input is unavailable. 대분류 is required (placeholder `선택`); 소분류 defaults to `소분류 없음` and resets when 대분류 changes. The major selector is disabled while loading or when no categories exist. An empty list shows `엑셀을 먼저 업로드하면 분류를 선택할 수 있어요.`; a fetch failure shows `분류를 불러오지 못했어요.` and `분류 다시 시도`.

## How to get to it (user POV)

- Click the menu link `거래 목록` (wide) or `거래` (narrow).
- On home, click the card `수입 ₩ …`.

## Driving it with the built-in browser

Preconditions:

- Baseline seed has 12,960 of my transactions across 12 months (지난달 1,081).

- **List.** Open from the menu. With `내 거래` selected, the list shows seeded rows such as `김밥`.
- **Search.** Type `택시` into `검색`. Only the 3 taxi rows remain.
- **Detail.** Click a row. A panel named after the description opens with the category fields.
- **Narrow layout.** At 375×812 the page fits the viewport: `document.documentElement.scrollHeight` equals `innerHeight`, the list scrolls inside its own box, the list spans the full screen width, and the list extends down to the tab bar without a pager. Other narrow pages keep the page-scroll layout (`main` stays `overflow: visible`); the dashboard is long enough to show it (`scrollHeight` > `innerHeight`).
- **Cards (narrow).** Always three lines: description / amount; category / time; tags then labelled memo on the left, edited then hidden then group member on the right. Memo wraps into the remaining width; status/member stay at the top of line 3. Long member names wrap within 128px. An empty third line retains the tag-chip minimum height. Loading cards match the empty three-line cards. Tags retain search, expanded touch targets, and read-only appearance in dashboard dialogs.
- **Day groups (both widths).** Latest/oldest sorting groups by the date in occurredAt. The header reads `10월 5일 (월)` and income then expense totals. Totals use all filtered rows for that day, including hidden personal rows and rows beyond the 300-row render boundary; KRW only, no transfers, refunds reduce expense. Zero totals disappear. Income/expense masks apply independently; a net refund has a plus sign but retains expense color. Narrow headers stick within their day; wide date headers do not stick. Neither clicking nor Enter opens a date header; headers are excluded from selection and counts.
- **Time and sorting.** Grouped cards show `HH:mm`; grouped tables label the sortable time column `시각`. Amount order is ungrouped and shows `MM-DD HH:mm` / `일시`. Wide table header sorting overrides the sort button: amount removes grouping, time restores it in that direction. Until a header sort is used, follow the server order. Dashboard category dialogs remain ungrouped with full date/time. Check keyboard movement across days and focus return after closing details.
- **Period (both widths).** Choose `3개월`, then `적용`. The label becomes `9월~11월` (`25.12~26.11` once another year is involved) and the arrows become `이전 3개월`/`다음 3개월`. A single month requests `?month=`, several months `?from=&to=`. More than 12 months or a reversed range disables `적용` with the trend range message. At 360px nothing overflows horizontally and `그룹` stays on one line.
- **Month groups (both widths).** Several months in date order group by month instead of day: chevron, `11월`, whole-month count, income/expense totals. Only the first month starts expanded. Click, Enter or Space toggles (`aria-expanded`); in the wide table arrow keys reach the header row. Collapsed months do not count toward the 300 rendered rows, but select all includes them. Rows show `MM-DD HH:mm`. Amount order has no groups. Opening, saving or deleting a transaction keeps the expanded months. Seed: 12 months hold 12,960 of my transactions, so select all exceeds the 1,000 bulk edit limit and shows the notice.
- **From the dashboard trend.** On `/dashboard/major` or `/dashboard/minor?major=…`, switch the trend card to `표로 보기`. A category name (`주거/공과금 거래 보기`) opens the whole viewed period, a month cell only that month. The list opens on `그룹 거래` with the chip `주거/공과금 ×` and `N건 합계 -₩ …`, which equals the trend amount. The filter sheet opens with only `지출` and that category selected; applying it unchanged keeps the chip, and applying another selection replaces it. Refresh keeps it; × clears only the category; Back restores the trend preset and table view; the menu link returns to last month and my transactions. `localStorage['saladbowl.transactionFilter']` stays unchanged.
- **Progressive rendering.** Start with 300 rows. A sentinel inside the list scroll area renders 300 more when within 600px of the end; it keeps extending while visible and disappears once all rows are rendered. The hidden `status` reads `300 / 1081건 표시`. Sorting resets to 300 rows and scrolls to the top; refetching preserves the rendered count. Select all includes rows not rendered yet.

## Gotchas

- At narrow width the detail panel opens as an overlay instead of a side panel. Check that it closes.
- The seed has 6 transactions a month, which does not overflow the list at 375×812. Add a few fake ones through the add form (or `POST /api/me/transactions` with the seed token) to see the inner scroll.
- If the sidebar view was open on a wide window and the window narrows, the list and the panel stack vertically and each scrolls on its own.
