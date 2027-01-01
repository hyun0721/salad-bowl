# Tax spending plan

소득공제 › 지출계획 (`/tax/plan`) holds the larger purchases a member still expects in the selected tax year. Each row is one plan with a category, an approximate amount and a month. The plans belong to the member, not to the year record, so a year without a record has them too. Checking a row completes it and removes it from the list. The analysis counts the remaining plans (see tax-analysis.md). The plans remain personal, regardless of the header group; the member can share chosen plans with chosen groups.

## Sub-features

- `plan-list`: the first card shows `남은 계획 N건`, their sum and `[추가]`. Below it are month groups with sums. Each row has a check button (`… 지출 완료`) and a body button that opens the edit dialog.
- `plan-overdue`: a plan whose month ended on or before the latest statement date moves to `확인이 필요해요` with `예상에서 뺐어요`, and leaves the count and the forecast until it is checked or its month changes.
- `plan-complete`: an undecided general plan first asks `무엇으로 결제했나요?` with `신용카드`, `체크·현금`, `취소`. Other plans complete at once. The line under the list reads `완료 N건 · 최근: …` with `[되돌리기]`.
- `plan-dialog`: `지출계획 추가` and `지출계획 수정` open centered at every width. The category selects list only the member's expense categories. 공제 구분 is suggested from the category and can be changed; 대중교통 is offered while the chosen month is in 2026 or earlier. `+1만` … `+100만` add to the amount. Categories the law excludes (보험, 금융, 관리비·공과금·인터넷 under 주거/통신, and 통행료·차량보험 under 자동차) show a reason and block `[추가]`.
- `plan-sharing`: the bottom of the add and edit dialogs lists the member's groups as checkboxes. New plans start private; editing starts with the plan's shared groups, independently of the header group. Saving applies changed choices. If groups cannot be loaded, the other fields can still be saved without changing existing sharing. Shared rows show known group names; unavailable names fall back to `그룹에 공유 중`. Group members can see the category, description, amount, planned month, and completion state, but only the owner can edit. The group viewing screen is still pending.
- `plan-month`: `예정한 달` opens a year and month picker titled `예정한 달` (a bottom sheet on narrow screens, a popover on wide ones) with `이전 해`, `다음 해` and twelve month buttons. Only this Korean month through December of next year can be chosen. A plan saved with a month that has passed keeps it until another month is chosen. A new plan starts at next month (12월 at the latest), or at 1월 when next year is viewed.
- `plan-other-year`: saving to another year keeps the viewed year and shows `YYYY년 M월 계획으로 저장했어요.` with `[YYYY년 보기]` above the list. The button switches the year and moves focus to the list title. Changing the year or saving again removes the notice.
- `plan-transit-2027`: choosing a month from 2027 for a 대중교통 plan shows `2027년부터는 대중교통 구분이 없어 일반으로 저장해요.` and saves 일반. Choosing 2026 again restores 대중교통.
- `plan-delete`: `[삭제]` in the edit dialog asks once more.
- `plan-no-record`: a year without a record still lists, adds, edits and completes plans. Below the list it shows `총급여를 입력하면 예상 공제액과 결제수단 추천을 볼 수 있어요.` with `[입력자료로 가기]`. A future year can be planned, but the check buttons are off.

## Driving it with the built-in browser

Preconditions:

- Baseline seed. The owner's plans are 가상 겨울옷 500,000 (신용카드, 11월), 가상 가족 모임 300,000 (체크·현금영수증, 9월), 가상 세탁기 1,200,000 (미정, 12월), 가상 명절 장보기 100,000 (전통시장, 9월), 가상 김장 100,000 (전통시장, 미정, 11월), 가상 연말 공연 100,000 (문화체육, 미정, 12월), and up to 2026 가상 기차표 100,000 (대중교통, 9월). Their sum up to 2026 is ₩ 2,400,000.

- **Complete and undo.** Check `가상 세탁기`, choose `신용카드`: the row leaves, focus moves to `남은 계획 6건`, and `완료 1건 · 최근: 가상 세탁기` shows. The analysis names the completed amount. Press `[되돌리기]`: the row returns as 신용카드. Edit it back to `미정`.
- **Add.** `[추가]` → 대분류 `문화` suggests `공제 구분: 문화체육`. Press `+50만`, `[추가]`: the row appears under next month (12월 at the latest).
- **Conflict.** Open the list in two tabs and complete a plan in the first. Completing it in the second shows `다른 곳에서 수정되거나 삭제됐어요. …` and reloads the list.
- **Overdue.** Set a card's date to `YYYY-09-30` on the inputs page: the September plans move to `확인이 필요해요`.
- **Next year.** Pick next year without entering its basic info: the salary hint shows, the check buttons of its plans are disabled and the dialog has no 대중교통 from 2027.
- **Move to another year.** Edit `가상 겨울옷`, open `예정한 달`, press `다음 해`, choose `3월`, `[저장]`: the row leaves, the notice shows and focus moves to the list title. `[YYYY년 보기]` opens next year with the row under `3월`.
- **Month keys.** In the picker, the arrows move by one or four months, Home and End to the ends of the year, PageUp and PageDown by a year. Escape closes only the picker and focus returns to the field.
- **Sharing.** Add and edit a plan with two groups and confirm that only the checked groups are saved. A departed group's save error leaves the dialog open and refreshes the group choices. Group loading failure leaves the plan's existing shares intact.
- **Mask and sizes.** `지출` hides every amount. No page-level horizontal scroll at 320px, including long group names. Row targets are at least `--touch-target` tall at `mobile`.

## Gotchas

- 완료한 날 is a date, so after a reload `최근` is the latest date, then the highest id.
- The page uses `/api/plan-items` only. Against an API without it, reading and saving fail and nothing goes to `/api/tax/years/{year}/plan-items`.
- The old `PUT /api/tax/years/{year}/plan` answers 410 and never saves.
