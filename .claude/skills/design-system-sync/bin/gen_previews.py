"""Write components/<Comp>/preview.html for the Salad Bowl design system artifact.

Usage: python3 gen_previews.py <icons.json from build_css.py> <out components dir>
Only previews are generated. Each component's README.md lives in the artifact and is edited there.
"""
import json, os, sys

ICONS = json.load(open(sys.argv[1]))
OUT = sys.argv[2]


def icon(name, size=20):
    return (f'<svg viewBox="0 0 24 24" width="{size}" height="{size}" aria-hidden="true" focusable="false" fill="none" '
            f'stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">{ICONS[name]}</svg>')


X = f'<button type="button" class="Ui-button Ui-iconButton Ui-ghost" aria-label="닫기">{icon("x")}</button>'

HEAD = '''<!doctype html>
<html>
<head>
<meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;500;600;700&amp;display=swap">
<style>
  /* 미리보기 배치 전용. 부품의 모양은 components/bundle.css(앱 CSS 그대로)가 그린다. */
  html, body { margin: 0; background: var(--surface-100); }
  .demo { display: flex; flex-wrap: wrap; gap: 16px; padding: 16px; align-items: flex-start; }
  .panel { margin: 0; padding: 12px; border: 1px solid var(--line); border-radius: 12px; display: flex; flex-direction: column; gap: 10px; align-items: flex-start; }
  .panel > figcaption { font-size: var(--text-sub); line-height: 18px; color: var(--ink-muted); }
  .panel.fill { align-items: stretch; }
  .stage { position: relative; transform: translateZ(0); overflow: hidden; border-radius: 8px; }
  .anchor { position: relative; }
  .float { position: absolute; left: 0; top: calc(var(--control-height) + 4px); z-index: 2; }
  .tx { display: flex; justify-content: space-between; gap: 8px; }
  .tx-sub { display: flex; justify-content: space-between; gap: 8px; font-size: var(--text-sub); color: var(--ink-muted); }
</style>
</head>
<body>
<div class="demo">
'''
TAIL = '''</div>
</body>
</html>
'''


def panel(caption, inner, narrow=False, cls='', style=''):
    c = 'sb panel' + (' sb-narrow' if narrow else '') + (' ' + cls if cls else '')
    st = f' style="{style}"' if style else ''
    return f'<figure class="{c}"{st}><figcaption>{caption}</figcaption>\n{inner}\n</figure>\n'


def stage(inner, w, h):
    return f'<div class="stage" style="width:{w}px;height:{h}px;--visual-viewport-height:{h}px">{inner}</div>'


def field(label, inp, error='', desc=''):
    d = f'<span class="Field-description">{desc}</span>' if desc else ''
    e = f'<span class="Field-error">{error}</span>' if error else ''
    return f'<div class="Field-field"><label class="Field-label">{label}</label>{inp}{d}{e}</div>'


def text_input(value='', attrs=''):
    return f'<input class="Field-input" value="{value}" {attrs}>'


def dialog_header(title, action=X):
    return f'<div class="Ov-header"><h2 class="Ov-dialogTitle">{title}</h2>{action}</div>'


def modal(title, body, footer=None, wide=False, action=X):
    mcls = 'Ov-modal' + (' Ov-wide' if wide else '') + (' Ov-pinned' if footer else '')
    inner = dialog_header(title, action)
    inner += (f'<div class="Ov-scrollBody">{body}</div><div class="Ov-footer">{footer}</div>' if footer else body)
    return f'<div class="Ov-backdrop"><div class="{mcls}"><section role="dialog" aria-label="{title}" class="Ov-content Ov-typography">{inner}</section></div></div>'


def sheet(title, body, footer=None, action=X):
    inner = dialog_header(title, action)
    inner += (f'<div class="Ov-scrollBody">{body}</div><div class="Ov-footer">{footer}</div>' if footer else body)
    pinned = ' Ov-pinned' if footer else ''
    return f'<div class="Ov-sheetBackdrop"><div class="Ov-modalSheet{pinned}"><section role="dialog" aria-label="{title}" class="Ov-content Ov-typography">{inner}</section></div></div>'


def switch(label, on=False, disabled=False):
    a = (' data-selected' if on else '') + (' data-disabled' if disabled else '')
    return f'<label class="Field-check"{a}><span class="Field-track" aria-hidden="true"><span class="Field-thumb"></span></span>{label}</label>'


def checkbox(label, state='off', disabled=False):
    a = {'on': ' data-selected', 'mixed': ' data-indeterminate', 'off': ''}[state] + (' data-disabled' if disabled else '')
    mark = {'on': icon('check', 16), 'mixed': '−', 'off': ''}[state]
    return f'<label class="Field-check"{a}><span class="Field-box" aria-hidden="true">{mark}</span>{label}</label>'


def radio(label, selected=False):
    a = ' data-selected' if selected else ''
    ind = '<span class="Opt-indicator"></span>' if selected else ''
    return f'<div class="Opt-radio"{a}><span class="Opt-radioMark" aria-hidden="true">{ind}</span>{label}</div>'


def select(label, value, variant='inline', disabled=False, placeholder=False, item_icon=None):
    cls = 'Select-select' + (' Select-field' if variant == 'field' else '')
    a = ' data-disabled' if disabled else ''
    v = f'<span class="Select-withIcon">{icon(item_icon, 18)}{value}</span>' if item_icon else value
    return (f'<div class="{cls}"><span class="Select-label">{label}</span><button type="button" class="Select-trigger"{a}>'
            f'<span class="Select-value"{" data-placeholder" if placeholder else ""}>{v}</span>'
            f'<span class="Select-chevron">{icon("chevron-down", 18)}</span></button></div>')


def seg(items, selected, disabled=(), extra=''):
    out = []
    for it in items:
        a = (' data-selected' if it == selected else '') + (' data-disabled' if it in disabled else '')
        out.append(f'<button type="button" class="Seg-segment{extra}"{a}>{it}</button>')
    return ''.join(out)


def day_header(date, income=None, expense=None):
    tot = (f'<span class="Day-income">{income}</span>' if income else '') + (f'<span>{expense}</span>' if expense else '')
    return f'<div class="Day-header"><span class="Day-date">{date}</span><span class="Day-totals">{tot}</span></div>'


def card(desc, amount, sub, when, cls='', attrs='', check=None):
    content = (f'<div class="tx"><span>{desc}</span><span class="num">{amount}</span></div>'
               f'<div class="tx-sub"><span>{sub}</span><span>{when}</span></div>')
    if check is not None:
        content = f'<div style="display:flex;gap:8px;align-items:center">{checkbox("", check)}<div style="flex:1">{content}</div></div>'
    return f'<div class="Cl-card{cls}" role="row"{attrs}>{content}</div>'


CARDS = {}


def card_def(name, group, height, subtitle, previews):
    CARDS[name] = (group, height, subtitle, previews)


# ---------- 창 ----------
group_form = (f'<form class="Ui-stack">{field("그룹 이름", text_input("우리집"))}'
              '<div style="display:flex;justify-content:flex-end"><button type="submit" class="Ui-button Ui-primary">만들기</button></div></form>')
basic_footer = ('<div class="Ui-confirmActions"><button type="button" class="Ui-button">취소</button>'
                '<button type="submit" class="Ui-button Ui-primary Ui-cta">저장</button></div>')
card_dialog = f'<form class="Ui-stack">{field("카드사명", text_input("가나카드"))}{field("메모 (선택)", text_input())}</form>'
card_def('Dialog', '창', 380, '조건부로 그려 여닫는 입력 창',
         panel('넓은 화면 · 가운데 창', stage(modal('새 그룹 만들기', group_form), 520, 300))
         + panel('좁은 화면 · 하단 시트, 저장 중(닫기 막음)', stage(
             sheet('신용·체크 자료 추가', card_dialog,
                   footer=basic_footer.replace('class="Ui-button"', 'class="Ui-button" disabled').replace('Ui-cta"', 'Ui-cta" disabled'),
                   action=X.replace('aria-label="닫기"', 'aria-label="닫기" disabled')), 375, 340), narrow=True))

sort_btn = f'<button type="button" class="Ui-button Ui-iconButton Opt-trigger" aria-label="정렬, 최신순">{icon("arrow-up-down")}</button>'
minor_btn = f'<button type="button" class="Ui-button Ui-iconButton" aria-label="식비 소분류 보기">{icon("list-tree")}</button>'
frame_actions = f'<div class="Ui-row">{minor_btn}{sort_btn}{X}</div>'
frame_body = ('<p style="margin:0">3건 · 합계 ₩ 31,300</p>'
              '<table class="Dt-table"><thead class="Dt-head"><tr><th class="Dt-cell">일시</th><th class="Dt-cell">내용</th><th class="Dt-cell Dt-end">금액</th></tr></thead><tbody>'
              '<tr class="Dt-row"><td class="Dt-cell num">11-29 12:30</td><td class="Dt-cell">점심 식사</td><td class="Dt-cell Dt-end num">-₩ 9,000</td></tr>'
              '<tr class="Dt-row"><td class="Dt-cell num">11-28 19:10</td><td class="Dt-cell">장보기</td><td class="Dt-cell Dt-end num">-₩ 18,000</td></tr>'
              '<tr class="Dt-row"><td class="Dt-cell num">11-27 08:40</td><td class="Dt-cell">커피</td><td class="Dt-cell Dt-end num">-₩ 4,300</td></tr></tbody></table>')
card_def('DialogFrame', '창', 380, '열림 값과 머리글·크기를 정하는 창',
         panel('넓은 창(wide) · 머리글 고정 · 머리글 조작', stage(modal('식비', frame_body, wide=True, action=frame_actions), 720, 320)))

confirm_footer = ('<div class="Ui-confirmActions"><button type="button" class="Ui-button">취소</button>'
                  '<button type="button" class="Ui-button Ui-dangerFill Ui-cta">나가기 확인</button></div>')
confirm_pending = ('<div class="Ui-confirmActions"><button type="button" class="Ui-button" disabled>취소</button>'
                   '<button type="button" class="Ui-button Ui-dangerFill Ui-cta" disabled>나가기 확인</button></div>')
desc = '<p>우리집에서 나가면 다시 초대받아야 합류할 수 있어요. 나갈까요?</p>'
triggers = (f'<div class="Ui-row"><button type="button" class="Ui-button Ui-danger">그룹 나가기</button>'
            f'<button type="button" class="Ui-button Ui-danger">{icon("user-minus", 18)}내보내기</button>'
            f'<button type="button" class="Ui-button Ui-danger Ui-iconButton" aria-label="가나카드 자료 삭제">{icon("trash", 18)}</button></div>')
card_def('ConfirmDialog', '창', 400, '되돌릴 수 없는 동작을 한 번 더 묻는 창',
         panel('트리거(위험 외곽선)', triggers)
         + panel('열림', stage(modal('그룹 나가기', desc, footer=confirm_footer), 480, 280))
         + panel('실행 중 · 실패 문구', stage(modal('그룹 나가기', desc + '<p role="alert" class="Ui-alert">잠시 후 다시 시도해 주세요.</p>', footer=confirm_pending), 480, 280)))

group_radios = f'<div class="Opt-group" role="radiogroup" aria-label="그룹 선택">{radio("우리집", True)}{radio("회사 동기")}{radio("여행 모임")}</div>'
bs_sheet = (f'<div class="Bs-backdrop"><div class="Bs-sheet"><section role="dialog" aria-label="그룹 선택" class="Bs-content Ov-typography">'
            f'<span class="Bs-handle" aria-hidden="true"></span>{dialog_header("그룹 선택")}{group_radios}</section></div></div>')
bs_triggers = (f'<div class="Ui-row"><button type="button" class="Bs-trigger" aria-label="그룹 선택, 현재: 우리집">{icon("layers")}<span class="Bs-triggerText">우리집</span></button>'
               f'<button type="button" class="Bs-trigger" aria-label="설정">{icon("settings")}</button>'
               f'<button type="button" class="Bs-trigger" aria-label="계정">{icon("user")}</button></div>')
card_def('BottomSheet', '창', 440, '좁은 화면에서 아이콘 버튼으로 여는 하단 시트',
         panel('트리거(머리글)', bs_triggers, narrow=True)
         + panel('열림 · 그룹 선택', stage(bs_sheet, 375, 320), narrow=True))

settings = (f'<div class="App-settingsContent"><div class="App-settingsRow"><span>화면 모드</span><div class="Seg-track" role="radiogroup" aria-label="화면 모드">{seg(["시스템", "라이트", "다크"], "시스템")}</div></div><h3>금액 숨기기</h3>'
            f'{switch("수입 금액 숨기기")}{switch("지출 금액 숨기기", True)}{switch("이체 금액 숨기기")}'
            f'<div class="App-settingsRow App-appRefresh"><div><div>앱 새로고침</div><p class="Ui-muted">화면이 이상하면 최신 버전을 다시 받아요</p></div>'
            f'<button type="button" class="Ui-button">{icon("refresh-cw", 18)}새로고침</button></div></div>')
ro_wide = (f'<div class="anchor" style="height:300px;width:300px"><button type="button" class="Ui-button">{icon("settings", 18)}설정</button>'
           f'<div class="Ov-popover float" style="width:280px"><section role="dialog" aria-label="설정" class="Ov-dialog Ov-typography">{settings}</section></div></div>')
types = ''.join(f'<button type="button" class="Seg-segment" style="flex:1" aria-pressed="{p}">{t}</button>' for t, p in (('지출', 'true'), ('수입', 'true'), ('이체', 'false')))
filter_panel = (f'<div class="Opt-panel"><div class="Opt-group"><span class="Opt-legend">거래 종류</span><div class="Seg-track">{types}</div></div>'
                '<div class="Opt-actions Opt-ctaActions"><button type="button" class="Ui-button">초기화</button>'
                '<button type="button" class="Ui-button Ui-primary Ui-cta">적용</button></div></div>')
ro_close = f'<button type="button" class="Ui-button Ui-iconButton Ui-ghost Ov-close" aria-label="닫기">{icon("x")}</button>'
ro_sheet = (f'<div class="Ov-sheet"><section role="dialog" aria-label="내역 필터" class="Ov-dialog Ov-typography">'
            f'<div class="Ov-sheetHeader"><h2 class="Ov-title">내역 필터</h2>{ro_close}</div>{filter_panel}</section></div>')
card_def('ResponsiveOverlay', '창', 400, '넓은 화면은 팝오버, 좁은 화면은 하단 시트',
         panel('넓은 화면 · 트리거 아래 팝오버(설정)', ro_wide)
         + panel('좁은 화면 · 하단 시트, 닫기 버튼(내역 필터)', stage(ro_sheet, 375, 320), narrow=True))

# ---------- 선택 ----------
listbox = (f'<div class="Ov-popover Ov-typography" style="width:220px"><div class="Select-list" role="listbox" aria-label="대분류">'
           f'<div class="Select-item" role="option" data-selected><span>식비</span>{icon("check", 18)}</div>'
           '<div class="Select-item" role="option" data-hovered><span>교통</span></div>'
           '<div class="Select-item" role="option"><span>주거·통신</span></div></div></div>')
card_def('Select', '선택', 300, '목록을 펼쳐 하나를 고르는 선택',
         panel('인라인(필터 줄)', select('그룹', '우리집'))
         + panel('필드(폼) · 자리 문구 · 비활성', '<div class="Ui-stack" style="width:260px">'
                 + select('대분류', '식비', 'field') + select('소분류', '선택', 'field', disabled=True, placeholder=True)
                 + select('화면 모드', '다크', 'field', item_icon='moon') + '</div>')
         + panel('펼친 목록(넓은 화면 팝오버)', listbox))

card_def('SegmentedControl', '선택', 200, '늘 하나가 선택된 짧은 값 전환',
         panel('넓은 화면', f'<div class="Seg-track" role="radiogroup" aria-label="범위">{seg(["내 거래", "그룹 거래"], "내 거래")}</div>'
               f'<div class="Seg-track" role="radiogroup" aria-label="기간">{seg(["전월 비교", "3개월", "6개월", "12개월", "직접 지정"], "6개월")}</div>')
         + panel('좁은 화면 · 비활성 항목', f'<div class="Seg-track" role="radiogroup" aria-label="범위">{seg(["나", "그룹"], "나", disabled=("그룹",))}</div>'
                 f'<div class="Seg-track" role="radiogroup" aria-label="기간">{seg(["전월", "3개월", "6개월", "12개월", "직접"], "3개월")}</div>', narrow=True))

tabs = (f'<div style="width:340px"><div class="Seg-track Tabs-list" role="tablist" aria-label="로그인 또는 회원가입">'
        f'{seg(["로그인", "회원가입"], "로그인", extra=" Tabs-tab")}</div>'
        f'<div class="Tabs-panel" role="tabpanel" style="padding-top:12px">{field("이메일", text_input("me@example.com"))}</div></div>')
steps = (f'<div style="width:340px"><div class="Seg-track Tabs-list" role="tablist" aria-label="분석 단계">'
         f'{seg(["① 현황", "② 지출계획", "③ 추천"], "② 지출계획", extra=" Tabs-tab")}</div></div>')
card_def('Tabs', '선택', 220, '고른 탭의 패널만 보이는 전환',
         panel('로그인·회원가입', tabs) + panel('소득공제 분석 단계', steps))

card_def('Switch', '선택', 200, '누르는 즉시 반영되는 설정',
         panel('넓은 화면', '<div class="Ui-stack">' + switch('수입 금액 숨기기') + switch('지출 금액 숨기기', True) + switch('이체 금액 숨기기', disabled=True) + '</div>')
         + panel('좁은 화면(누름 영역 44px)', '<div class="Ui-stack">' + switch('수입 금액 숨기기', True) + switch('지출 금액 숨기기') + '</div>', narrow=True))

card_def('Checkbox', '선택', 200, '저장·적용 시 반영되는 선택',
         panel('상태', '<div class="Ui-stack">' + checkbox('모든 카테고리', 'mixed') + checkbox('식비', 'on') + checkbox('교통')
               + checkbox('수동 입력 거래도 삭제', 'on', disabled=True) + '</div>')
         + panel('목록 행 선택(slot="selection")', '<div class="Cl-list" style="width:300px">'
                 + card('점심 식사', '-₩ 9,000', '식비 · 한식', '12:30', attrs=' data-selected', check='on')
                 + card('커피', '-₩ 4,300', '식비 · 카페', '08:40', check='off') + '</div>', narrow=True))

sort_panel = (f'<div class="Opt-panel"><div class="Opt-group" role="radiogroup"><span class="Opt-legend">정렬 기준</span>'
              f'{radio("최신순")}{radio("오래된순")}{radio("금액 큰 순", True)}{radio("금액 작은 순")}</div>'
              '<div class="Opt-actions Opt-ctaActions"><button type="button" class="Ui-button">초기화</button>'
              '<button type="button" class="Ui-button Ui-primary Ui-cta">적용</button></div></div>')
sort_open = (f'<div class="anchor" style="height:330px;width:300px">{sort_btn}'
             f'<div class="Ov-popover float"><section role="dialog" aria-label="정렬" class="Ov-dialog Ov-typography">{ro_close}{sort_panel}</section></div></div>')
applied = f'<button type="button" class="Ui-button Ui-iconButton Opt-trigger Opt-applied" aria-label="정렬, 금액 큰 순">{icon("arrow-down-wide-narrow")}</button>'
asc = f'<button type="button" class="Ui-button Ui-iconButton Opt-trigger Opt-applied" aria-label="정렬, 오래된순">{icon("arrow-up-narrow-wide")}</button>'
card_def('SortButton', '선택', 380, '목록의 정렬 순서를 고르는 버튼',
         panel('트리거 · 기본, 적용됨(내림·오름)', f'<div class="Ui-row">{sort_btn}{applied}{asc}</div>')
         + panel('열림 · 적용 전 초안', sort_open))

# ---------- 입력 ----------
card_def('TextField', '입력', 300, '라벨·설명·검증 오류를 갖춘 글자 입력',
         panel('기본 · 설명', '<div class="Ui-stack" style="width:280px">'
               + field('그룹 이름', text_input('우리집'))
               + field('비밀번호 (8~64자)', text_input('', 'type="password"'), desc='영문과 숫자를 섞어 입력하세요.') + '</div>')
         + panel('읽기 전용 · 비활성 · 오류', '<div class="Ui-stack" style="width:280px">'
                 + field('초대 주소', text_input('https://salad-bowl.example/invite/abc123', 'readonly'))
                 + field('결제수단', text_input('가나카드', 'disabled'))
                 + field('내용', text_input('', 'data-invalid aria-invalid="true"'), error='이 입력란을 작성하세요.') + '</div>')
         + panel('여러 줄(TextAreaField)', '<div style="width:280px">'
                 + '<div class="Field-field"><label class="Field-label">메모</label><textarea class="Field-input" rows="2">#여행 숙소 예약금</textarea></div></div>'))

money = lambda label, v, attrs='': (f'<div class="Field-field"><label class="Field-label">{label}</label><div class="Money-money">'
                                    f'<input class="Field-input Money-input" inputmode="numeric" value="{v}" {attrs}><span class="Money-unit" aria-hidden="true">원</span></div>')
card_def('MoneyField', '입력', 220, '원 단위 정수 금액 입력',
         panel('기본 · 오류', '<div class="Ui-stack" style="width:260px">' + money('금액 (원)', '12,300') + '</div>'
               + '<div class="Ui-stack" style="width:260px">' + money('금액 (원)', '0', 'data-invalid aria-invalid="true"')
               + '<span class="Field-error">1원 이상 입력하세요</span></div></div>')
         + panel('좁은 화면', '<div style="width:300px">' + money('예상 총급여', '42,000,000') + '</div></div>', narrow=True))


def segs(parts, placeholder=False):
    a = ' data-placeholder' if placeholder else ''
    return ''.join(f'<span class="Dtp-segment"{a if p.strip(". :") else ""}>{p}</span>' for p in parts)


dtp = lambda label, parts, attrs='': (f'<div class="Field-field"><span class="Field-label">{label}</span><div class="Dtp-group"{attrs}>'
                                      f'<div class="Dtp-input">{segs(parts)}</div><button type="button" class="Dtp-button" aria-label="달력 열기">{icon("calendar", 18)}</button></div></div>')
cells = ['' for _ in range(0)] + [str(d) for d in range(1, 31)]
rows, week = [], []
for d in range(1, 31):
    week.append(d)
    if len(week) == 7:
        rows.append(week); week = []
rows.append(week + [None] * (7 - len(week)))
grid = '<table class="Dtp-grid"><thead><tr>' + ''.join(f'<th>{w}</th>' for w in '일월화수목금토') + '</tr></thead><tbody>'
for r in rows:
    grid += '<tr>' + ''.join('<td></td>' if d is None else f'<td><span class="Dtp-cell"{" data-selected" if d == 29 else ""}>{d}</span></td>' for d in r) + '</tr>'
grid += '</tbody></table>'
calendar = (f'<div class="Ov-popover" style="width:max-content"><section role="dialog" aria-label="일시" class="Ov-dialog Ov-typography"><div class="Dtp-calendar">'
            f'<header class="Dtp-header"><button type="button" class="Dtp-nav" aria-label="이전 달">{icon("chevron-left", 18)}</button>'
            f'<h2 class="Dtp-month">2026년 11월</h2><button type="button" class="Dtp-nav" aria-label="다음 달">{icon("chevron-right", 18)}</button></header>{grid}</div></section></div>')
card_def('DateTimePicker', '입력', 380, '날짜·시각을 칸별로 입력하거나 달력에서 고르는 입력',
         panel('날짜와 시각 · 날짜만 · 범위 밖', '<div class="Ui-stack" style="width:260px">'
               + dtp('일시', ['2026', '. ', '11', '. ', '29', '. ', '14', ':', '30'])
               + dtp('기준일', ['2026', '. ', '12', '. ', '31', '.'])
               + dtp('기준일', ['2027', '. ', '1', '. ', '5', '.'], ' data-invalid') + '</div>')
         + panel('달력(넓은 화면 팝오버)', calendar))

step = lambda d, name: f'<button type="button" class="Ui-button Mp-step" aria-label="{name}">{icon("chevron-" + d, 18)}</button>'
mp = lambda label, value, attrs='', hint='': (f'<div class="Mp-picker">{step("left", (label + " " if label else "") + "이전 달")}'
                                              f'<label class="Mp-field"><span class="{"" if label else "Mp-srOnly"}">{label or "월"}</span>'
                                              f'<input type="month" class="Ui-input" value="{value}" {attrs}></label>{step("right", (label + " " if label else "") + "다음 달")}{hint}</div>')
compact = (f'<div class="Mp-picker Mp-compact Step-stepper"><button type="button" class="Ui-button Mp-step Step-step" aria-label="이전 달">{icon("chevron-left", 18)}</button>'
           f'<label class="Mp-field Step-value"><span class="Mp-srOnly">월</span><span class="Mp-monthValue Step-text" aria-hidden="true">11월</span>'
           f'<input type="month" aria-label="월" class="Ui-input" value="2026-11"></label>'
           f'<button type="button" class="Ui-button Mp-step Step-step" aria-label="다음 달">{icon("chevron-right", 18)}</button></div>')
card_def('MonthPicker', '입력', 260, '조회 기준 연월과 이전·다음 달 이동',
         panel('넓은 화면 · 라벨 · 덜 입력한 값', '<div class="Ui-stack">' + mp('', '2026-11') + mp('시작 월', '2026-06')
               + mp('', '', 'aria-invalid="true"', '<p class="Ui-muted Mp-hint">2026-10처럼 연도와 월을 입력하세요.</p>') + '</div>')
         + panel('좁은 화면 · 축약 표시', compact, narrow=True))

search = lambda ph, v='': (f'<div class="Field-field"{"" if v else " data-empty"} style="width:280px"><label class="Field-srOnly">검색</label><div class="Field-search">'
                           f'<span class="Field-searchIcon">{icon("search", 18)}</span><input class="Field-input" placeholder="{ph}" value="{v}">'
                           f'<button type="button" class="Field-clear" aria-label="검색어 지우기">{icon("x", 18)}</button></div></div>')
card_def('SearchField', '입력', 200, '필터 줄의 검색어 입력',
         panel('넓은 화면 · 비어 있음, 입력됨', search('내용·카테고리·메모 검색') + search('내용·카테고리·메모 검색', '식비'))
         + panel('좁은 화면', search('검색', '#여행'), narrow=True))

drop = lambda attrs='', chip='', choose='': (f'<div class="Up-drop" role="group" aria-label="엑셀 파일 업로드" style="width:420px"{attrs}><span class="Up-dropIcon">{icon("sheet-upload", 32)}</span>'
                                  '<span class="Up-dropTitle">파일을 끌어다 놓거나 파일 선택 버튼을 누르세요</span>'
                                  '<span class="Ui-muted">.xlsx · 한 번에 최대 3개월치 · 512KB 이하 · 원본 파일과 개인정보 시트는 저장하지 않아요</span>'
                                  f'<button type="button" class="Ui-button Up-choose"{choose}>파일 선택</button>{chip}</div>')
chip = (f'<span class="Up-fileChip">{icon("sheet-upload", 18)}<span class="Up-fileName">2026-09.xlsx</span><span>2 KB</span>'
        f'<button type="button" class="Up-clear">{icon("x", 18)}<span>선택 취소</span></button></span>')
card_def('FileDropZone', '입력', 300, '파일 한 개를 끌어다 놓거나 골라 받는 영역',
         panel('기본 · 고른 파일', drop(chip=chip))
         + panel('업로드 중 · 파일 선택과 선택 취소 비활성',
                 drop(chip=chip.replace('class="Up-clear"', 'class="Up-clear" disabled'), choose=' disabled data-disabled'))
         + panel('끌어올림', drop(' data-drop-target')))

# ---------- 목록 ----------
cl = ('<div class="Cl-list" role="grid" aria-label="거래 목록" style="width:351px">'
      f'<section class="Cl-section"><div class="Cl-groupHeader">{day_header("11월 29일 (일)", "+₩ 50,000", "-₩ 21,300")}</div>'
      + card('점심 식사', '-₩ 9,000', '식비 · 한식', '12:30', cls=' Cl-current')
      + card('용돈', '<span style="color:var(--amount-income)">+₩ 50,000</span>', '수입 · 용돈', '10:00')
      + card('장보기', '-₩ 12,300', '식비 · 식료품', '09:15', attrs=' data-hovered') + '</section>'
      f'<section class="Cl-section"><div class="Cl-groupHeader">{day_header("11월 28일 (토)", None, "-₩ 4,300")}</div>'
      + card('커피', '-₩ 4,300', '식비 · 카페', '08:40') + '</section></div>')
card_def('CardList', '목록', 420, '좁은 화면에서 표 대신 쓰는 카드 목록',
         panel('좁은 화면 · 날짜 묶음 · 현재 항목', cl, narrow=True))

def th(label, w='', end=False, sort=None):
    cls = ' Dt-end' if end else ''
    sorting = ' data-allows-sorting' if sort is not None else ''
    style = f' style="width:{w}"' if w else ''
    up = 'Dt-up' if sort == 'asc' else ''
    arrow = f'<span aria-hidden="true" class="{up}">{icon("chevron-down", 14)}</span>' if sort else ''
    return f'<th class="Dt-cell{cls}"{sorting}{style}>{label}{arrow}</th>'
row = lambda cells, cls='', attrs='': (f'<tr class="Dt-row{cls}"{attrs}>' + ''.join(cells) + '</tr>')
td = lambda v, end=False: f'<td class="Dt-cell{" Dt-end num" if end else ""}">{v}</td>'
sel = lambda state: td(checkbox('', state))
table = ('<table class="Dt-table" aria-label="거래 목록" style="width:760px"><thead class="Dt-head"><tr>'
         + th('선택', '48px') + th('시각', '110px', sort='asc') + th('카테고리') + th('내용') + th('결제수단', '110px') + th('금액', '120px', True, sort='')
         + '</tr></thead><tbody>'
         + f'<tr class="Dt-groupRow"><td class="Dt-groupCell" colspan="6">{day_header("11월 28일 (토)", None, "-₩ 4,300")}</td></tr>'
         + row([sel('off'), td('08:40'), td('식비 · 카페'), td('커피'), td('가나카드'), td('-₩ 4,300', True)])
         + f'<tr class="Dt-groupRow"><td class="Dt-groupCell" colspan="6">{day_header("11월 29일 (일)", "+₩ 50,000", "-₩ 21,300")}</td></tr>'
         + row([sel('on'), td('09:15'), td('식비 · 식료품'), td('장보기'), td('가나카드'), td('-₩ 12,300', True)], attrs=' data-selected')
         + row([sel('off'), td('10:00'), td('수입 · 용돈'), td('용돈'), td('계좌'), td('<span style="color:var(--amount-income)">+₩ 50,000</span>', True)], cls=' Dt-current')
         + row([sel('off'), td('12:30'), td('식비 · 한식'), td('점심 식사'), td('가나카드'), td('-₩ 9,000', True)], attrs=' data-hovered')
         + '</tbody></table>')
card_def('DataTable', '목록', 340, '넓은 화면에서 행을 열고 정렬·선택하는 표',
         panel('넓은 화면 · 시각 오름차순 · 날짜 묶음 · 선택 · 현재 행', table, cls='fill'))

for name, (group, height, subtitle, body) in CARDS.items():
    d = os.path.join(OUT, name)
    os.makedirs(d, exist_ok=True)
    marker = f'<!-- @dsCard group="{group}" height={height} subtitle="{subtitle}" -->\n'
    open(os.path.join(d, 'preview.html'), 'w').write(marker + HEAD + body + TAIL)
print(len(CARDS), 'components')
