# 아티팩트 참고

## 위치

- 디자인 시스템: https://claude.ai/artifact/Tt3aUZgcQfCuBDokrr8Hj9 (Design System 형식, 소유자 전용)
- 형식의 규칙 원문은 같은 아티팩트의 `SKILL.md`, `artifact-type/reference/format.md`, `craft.md`다.
  형식이 바뀌었을 수 있으니 처음 작업할 때 이 셋을 `read`로 다시 확인한다.

## 파일

| 경로(`project/` 아래) | 누가 쓰나 | 내용 |
|---|---|---|
| `design-system.json` | 우리, 작업의 마지막 호출 | 목차. 아이콘 에셋 기록(`assetGroups`)과 `lastChange` |
| `tokens.json` | 우리 | 토큰 원본. 페이지의 Colors·Typography·Spacing 화면이 읽는다 |
| `tokens.css` | `build_tokens_css.py` | `tokens.json`을 CSS 변수로 바꾼 것. 페이지가 저장할 때도 다시 만든다 |
| `README.md`, `mobile-baseline.md` | 우리 | 브랜드북 본문과 모바일 기준 |
| `assets/Icons/README.md`, `assets/Logos/README.md` | 우리 | 에셋 묶음 설명 |
| `components/bundle.css` | `build_css.py` | 미리보기 전용 스타일 |
| `components/<Comp>/preview.html` | `gen_previews.py` | 부품 미리보기 |
| `components/<Comp>/README.md` | 우리(아티팩트에서 직접) | 부품 지침 |
| `components/Cover/preview.html` | 우리 | 표지 |
| `api/*.md`, `manifest.json` | 페이지만 | 다른 에이전트용 요약. 쓰지 않는다 |

## 올리기

- 파일: `Artifact` `publish`에 `url`, `root`(read가 저장한 폴더), `file_path`(그중 한 파일의 절대 경로),
  `files`(나머지, `"project/<경로>": "project/<경로>"`)를 준다. 보내지 않은 파일은 그대로 남는다.
- `file_path` 없이 `files`만 주면 거절된다.
- 아이콘: `publish`에 `asset: true`, `file_paths`(25개까지)로 올린다. 결과의 id를
  `{"name": "<이름>.svg", "blob": "<id>", "size": <바이트>, "type": "image/svg+xml"}`로 `assetGroups.Icons.files`에 넣고
  `order`에도 추가한다.
- `lastChange`: `{"by": "김동현", "at": "<ISO-8601 지금>", "via": "Claude Code", "note": "<영문 한 줄>"}`.

## tokens.json의 함정

- 모든 묶음은 `{"tokens": [{"name", "value", "usage"}]}` 목록이다. 이름→값 맵은 화면에 안 보인다.
- 색 별칭은 `"{brand}"`처럼 쓴다. `var()`, `color-mix()`, `light-dark()`, 이름 색은 버려진다.
  앱의 `light-dark(a, b)`는 테마별 값 두 개로 나눠 적는다.
- `spacing`·`radius` 밖의 크기 토큰은 `size` 묶음에 둔다. 페이지는 "그 밖의 묶음"으로 따로 보여 준다.
- 그림자는 `shadow` 묶음에 둔다.
- 글자 스타일 이름은 `body`, `title`처럼 접두어 없이 쓴다. 생성되는 CSS 변수가 `--text-<이름>`이라
  `text-body`로 쓰면 `--text-text-body`가 된다. 설명에 대응하는 앱 토큰(`--text-body`)을 적는다.
- 이름은 모든 묶음에서 한 번만 쓴다(글자 스타일 제외). 중복은 버려진다.

## 미리보기 규칙

- 첫 줄은 `<!-- @dsCard group="창|선택|입력|목록" height=N subtitle="..." -->`이다.
- 페이지가 `tokens.css`와 `bundle.css`를 미리 넣어 준다. `bundle.css`는 `.sb` 안에서 앱 토큰을 다시 선언하므로
  미리보기는 앱 값 그대로 보이고, 페이지에서 토큰을 고쳐도 미리보기는 바뀌지 않는다. README에도 그렇게 적혀 있다.
- 좁은 화면 모양은 `.sb-narrow`로 보여 준다. `build_css.py`가 820px 이하 규칙을 이 클래스 안에도 복제한다.
- 가운데 창·시트처럼 `position: fixed`인 부품은 `transform`을 준 `.stage` 안에 두어야 칸 안에 그려진다.
- 떠 있는 목록은 `.float`(트리거 높이 + 4px 아래)에 둔다.
- 버튼·입력은 정적인 그림이다. 상태는 `disabled`, `data-disabled`, `data-selected` 같은 속성으로 그린다.
- 날짜 칸이 "2026.11.29.14:30"처럼 붙어 보이는 것은 앱과 같은 모양이다.

## 아이콘 사본

- 미리보기용 SVG 사본은 선 색을 `#1e2420`(라이트 `ink`)으로 고정한다. `<img>`는 글자색을 따르지 않는다.
- 형식: `viewBox="0 0 24 24"`, `fill="none"`, `stroke-width="1.75"`, 둥근 끝처리. `funnel-filled`만 채움 색도 `#1e2420`이다.
- 원본은 `apps/web/src/common/Icon.tsx`다. `build_css.py`가 뽑은 `icons.json`에서 만든다.

## 로컬 확인

- 브라우저 창은 `file://` 주소를 막는다. 출력 폴더에서 `python3 -m http.server <포트>`로 열고, 확인 뒤 끈다.
- 미리보기를 묶어 보는 확인용 HTML에는 `<meta charset="utf-8">`을 넣는다. 없으면 한글이 깨진다.
- 확인용 HTML은 `tokens.css`·`bundle.css`를 링크하고 `<html data-theme="dark">`로 다크를 본다.
- 캐시된 옛 화면이 보이면 주소에 `?v=2`를 붙인다.
