# Tax deduction analysis

소득공제 › 분석 (`/tax/analysis`, `h1` `소득공제` on wide screens) shows one member's analysis for the selected tax year in two views: `현황` (current deduction, limits, the forecast with the plans, usage shares, the folded calculation) and `추천` (payment method for the remaining plans). The server calculates every number; the page only draws them. Plans are written on `지출계획` (see tax-plan.md). Wide screens keep one centered column of at most 720px. The data is personal and does not change with the header group.

## Sub-features

- `analysis-entry`: `소득공제` in `navigation "주 메뉴"` opens `/tax`, which always goes to `/tax/analysis` at `현황`. The selected year is the one the tax pages keep in memory (this Korean year after a reload). The sidebar lists `분석`, `입력자료`, `지출계획` (and `연도별 세법 관리` for service admins) under `소득공제`; narrow screens show the in-page `소득공제 메뉴` with `분석 | 입력자료 | 지출계획` (plus `세법 관리` for admins).
- `analysis-start`: with no year record, or with no statement and no plan to count, the page shows `YYYY년 소득공제를 시작해요` with `[입력자료 넣기]` and `[지출계획 적기]` instead of the views. A record whose year has no law also reads `YYYY년 귀속 세법은 준비 중이에요. …`.
- `analysis-views`: `tablist "분석 보기"` with `현황` and `추천`. Notices sit above it: `추정` when statement dates differ, `근로기간 확인 필요` when the months are not 1–12, and `새 세법 버전이 적용됐어요` with `[새 버전으로 다시 계산]` (the old result stays until it is pressed).
- `analysis-status`: one wrapping line of `기준일` and `총급여`, then `region "소득공제 요약"` with `현재 소득공제액` and `계획 반영 예상`. `최저사용금액` reads `충족` with a full current bar and no expected row when the server marks the current amount as reached; otherwise it reads `현재% → 예상%` when a plan exists (whole percent, rounded down) and shows the expected amount. `인정공제액` and `추가인정공제액` show the current deduction as the large amount, with `한도의 n% / 한도 ₩…` below and `예상 ₩… (한도의 n%)` when a plan exists. The extra row names the eligible categories below its title. Bars overlap current and forecast except for a reached threshold. Completed plans that the statements do not cover yet are named in `완료한 계획 …은 입력자료에 아직 없어서 …`. Overdue plans are left out, with `[지출계획 확인]`. Below the card: `사용 비율` (tables `소비구분별` and `결제수단별`) and `계산 과정` (collapsed; `1. 최저사용금액 차감` → `2. 공제율 적용` → `3. 한도`).
- `analysis-no-plan`: without a plan the summary shows only current values, and `지출계획 (선택)` with `[지출계획 적기]` is the last card on the page. `추천` shows `현재 기준 추천` and `[지출계획으로 가기]`.
- `analysis-recommend`: `남은 계획 추천` states the conclusion for the undecided general spending (`체크카드·현금영수증이 유리해요`, `신용카드가 유리해요`, `어느 결제수단이든 같아요`, or `비교할 계획이 없어요`), the gain over the current payment ratio, `계획 반영 예상`, and `신용카드로 써도 되는 금액`. `항목별 추천` lists each remaining plan with its advice.
- `analysis-pending`: a record with blank cells shows `자료를 완료하면 계산해요`, `빈 칸 n개` and `[입력자료로 가기]` in both views. With complete data but no law, both show only `세법 준비 중`.
- `analysis-mask`: the `지출` mask hides every deduction, limit, and spending amount (`₩ •••••`) but not percentages or `충족`; the `수입` mask hides the salary only.

## How to get to it (user POV)

- Click `소득공제` in `navigation "주 메뉴"`, or `분석` under it (wide) or in `소득공제 메뉴` (narrow).

## Driving it with the built-in browser

Preconditions:

- Baseline seed (see tax-inputs.md) and `bin/doctor.sh` passing, including `seed tax analysis YYYY`. The owner's `YYYY` record holds salary ₩ 50,000,000, year total ₩ 17,800,000, all statements dated `YYYY-06-30`, and the plans listed in tax-plan.md. The numbers below are for the 2026 rules; from 2027 the seed has no 대중교통 plan and the results differ.

- **Entry.** As `verify@example.test` at `desktop`, click `소득공제`: `/tax/analysis` opens at `현황` and `분석` has `aria-current="page"`. As `verify5@example.test` (no record) the same click shows `YYYY년 소득공제를 시작해요`.
- **Sample numbers.** `현황` reads 현재 소득공제액 ₩ 1,475,000, 계획 반영 예상 ₩ 2,150,000, 최저사용금액 `충족` (현재 ₩ 17,800,000 / 기준 ₩ 12,500,000, full bar), 인정공제액 ₩ 1,475,000 (한도의 49%, 한도 ₩ 3,000,000; 예상 ₩ 2,150,000, 한도의 71%), 추가인정공제액 ₩ 0 (전통시장·대중교통·문화체육, 한도의 0%, 한도 ₩ 3,000,000), and `참고: 기본한도까지 남은 공제 여유 ₩ 1,525,000`. `추천` reads `체크카드·현금영수증이 유리해요` and ₩ 152,728.
- **Calculation.** `[계산 과정 보기]` has `aria-expanded="false"` on load. Expanded, 차감액 reads − ₩ 1,875,000 and the last line ₩ 1,475,000 equals the current deduction.
- **Incomplete.** As `verify5@example.test`, enter basic info for `YYYY` and add one card with only 일반 신용카드 filled: both views show `자료를 완료하면 계산해요`, `빈 칸 11개` and `[입력자료로 가기]`.
- **Law pending.** As `verify5@example.test`, pick next year and enter basic info only: the start card names the missing law. Add a complete card and cash receipt: both views show only `세법 준비 중`.
- **Mask.** Turn on `지출`: amounts read `₩ •••••`, percentages and the salary stay. Turn on only `수입`: only the salary hides. Turn masks off afterwards.
- **Sizes.** No page-level horizontal scroll at 320px. At `desktop` the column is centered and at most 720px wide.
- **Newer law (run last).** As `verify@example.test`, create a draft for `YYYY` on `연도별 세법 관리`, save it unchanged and apply it. The analysis keeps its numbers and shows `새 세법 버전이 적용됐어요. …` until `[새 버전으로 다시 계산]` is pressed. Applied versions cannot be deleted; relaunch the stack for a clean DB.

## Gotchas

- The analysis is not kept in the cache after leaving the page (`gcTime 0`), so opening it always shows `분석 불러오는 중` first and never an earlier result.
- The view resets to `현황` only when the page opens. Changing `귀속연도` keeps the view.
- `remainingToThreshold` is the smallest whole won that passes the threshold, so a total ₩ 3,200,000 short of it reads ₩ 3,200,001.
- `사용 비율` percentages have one decimal, half up, so a sum may differ from 100.0%.
