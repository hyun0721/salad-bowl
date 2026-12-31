# Home

Home (`/`, heading `홈`) shows a summary of the user's income and expenses for last month, last month's top five expenses, this year's income tax deduction advice, and the yearly monthly upload coverage. Uploading a Banksalad .xlsx export (up to 3 months and 512KB), managing a registered month, and the upload history all start from the coverage calendar.

## Sub-features

- `home-summary` shows last month's income and expense summary as read-only 수입·지출 totals (no navigation or button interaction), and one line comparing the expense with the month before (`전월보다 ₩ … 더 썼어요.`).
- `home-ranking` shows `지난달 지출 랭킹`: the top five of my own expenses by `분류` or `거래`, or the selected group's category expenses by `그룹`. A category row opens my transactions of that category; a transaction row opens its detail; a group row opens the selected group's last-month category transactions. The group tab alone requests group summaries and keeps its selection when switching groups, clearing the previous group's rows and dialog.
- `home-tax` shows `소득공제 추천` with this year's conclusion and its basis date. Without data for this year it shows `소득공제 결과` of last year, or one next step (`입력자료 넣기` / `입력자료로 가기`).
- `home-empty` replaces the summary amounts with `<M>월 거래 올리기` when last month has no transactions, and hides the ranking.
- `home-coverage` shows the 12-month `월별 등록 현황` calendar and year controls `이전 연도` / `다음 연도`.
- `home-month-dialog` opens `<YYYY년 M월> 데이터 업로드` for an unregistered month, or `<YYYY년 M월> 데이터` for a registered month with `다시 업로드` and delete actions.
- `home-upload-form` uses the drop zone `엑셀 파일 업로드` with the button `파일 선택`, then the `업로드` submit, inside the month dialog. The result status reads `업로드가 끝났어요.` with 전체/신규/갱신/변경 없음.
- `home-upload-history` opens the `업로드 이력` dialog from the icon button `업로드 이력` to the right of the year controls: file name, time, and 신규/갱신/변경 없음 for every batch.
- `home-deeplink` accepts `/?month=YYYY-MM`, opens the matching month dialog, then removes `?month=` from the address. The old address `/upload?month=YYYY-MM` redirects here and behaves the same; `/upload` alone lands on home.
- `home-order` stacks `지난달 내 요약`, `지난달 지출 랭킹`, `소득공제 추천`, `월별 등록 현황` on narrow screens. Wide screens put the coverage and the tax card on the left (wider) and the summary and ranking on the right.

## How to get to it (user POV)

- Log in. Home is the landing page.
- Click the menu link `홈`.

## Driving it with the built-in browser

Preconditions:

- Baseline seed: the previous 12 complete months are registered, with 12 monthly batches per member (`seed-owner-1.xlsx` through `seed-owner-12.xlsx` for the owner). Row counts per relative month are in [seed-expected.json](seed-expected.json).

- **Summary.** The last-month summary shows income and expense, as read-only 수입·지출 totals. Clicking them stays on home; Tab skips them. Amount masking still announces `금액 숨김`. The dashboard totals still open member dialogs.
- **Ranking.** Click the first `분류` row. The dialog total (`N건 · 합계 ₩ …`) equals the row amount. Switch to `거래` and click a row; its detail opens. Switch to `그룹`: check the top five positive category expenses (amount descending, Korean name for ties), bars, and previous-month differences. The footer names the actual group (`우리집 그룹 합계예요.`) and mentions differences only when visible. Missing or failed previous-month data hides only the comparison. Switch groups and confirm the tab remains selected with fresh rows and no old dialog. Open a group row and delete its last transaction: the empty dialog stays open; closing it returns focus to the home summary heading if the ranking row disappeared. Check masked row names and amounts. With only income last month, all three tabs remain available. Group-list loading uses ranking skeletons; group-list and summary errors offer `다시 시도`. No membership offers `그룹 만들기` linking to `/groups`; empty group expense and refunds show their separate messages. A summary refetch failure retains received rows.
- **Tax card.** The conclusion equals the one on `소득공제` › `추천`. `분석 보기` opens `/tax/analysis` on the year shown on the card, also after another year was picked there.
- **Empty month.** Log in as `verify5@example.test` (no data). Click `<M>월 거래 올리기`; the upload dialog for last month opens.
- **Order.** At `mobile`, the `h2` order is `지난달 내 요약 (…)` → `지난달 지출 랭킹` → `소득공제 추천` → `월별 등록 현황`. At `desktop`, the coverage card is on the left with the tax card right below it. There is no `지난달 업로드` card and no `파일 올리기` card.
- **Coverage.** The calendar shows the seeded months as registered with their row counts (see seed-expected.json). `이전 연도` / `다음 연도` change the year.
- **Deep link (missing month).** Open `/?month=<YYYY-MM 13 months before today>` (outside the 12 seeded months; check the calendar shows it as 미등록). The `<YYYY년 M월> 데이터 업로드` dialog opens and the address becomes `/`. Reload; no dialog opens.
- **Old address.** Open `/upload?month=<same month>`. The address becomes `/` and the same dialog opens. Open `/upload`; home shows with no dialog.
- **History.** Click the icon button `업로드 이력`. The dialog lists 12 batches; the row count of `seed-owner-1.xlsx` matches seed-expected.json.
- **Registered month.** Click a registered month. The `<YYYY년 M월> 데이터` dialog shows the counts, `다시 업로드`, and the delete action that needs the month typed.

## Gotchas

- The built-in browser cannot drive the OS file picker, so UI file selection and submit were not verified. Report the UI submit path as unverified unless a human picks the file.
- Files over 3 months or 512KB are rejected by the API. The form shows the error as an alert.
- Deleting a month changes the home summary and the dashboard. Restore it before another journey that expects seeded data.
- The dialogs slide up from the bottom on narrow screens and are centered on wide screens.
