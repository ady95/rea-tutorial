# toCsv 동작 명세 (notes-example)

대상: `C:/rea-labs/notes-example` (디렉터리 SHA-256 `92c09c11…bfc0e`)
REA 분석 Evidence: `ev_8aeecfd7…0ebbc` (analyze_javascript_application, 소스 4개 파싱 완료)

표기: **[REA]** = REA Evidence로 확인, **[SRC]** = 소스를 직접 읽어 확인, **[추론]** = 언어 규칙에서 도출

## 1. 호출 맥락

| 사실 | 근거 |
|---|---|
| `toCsv`는 `csv.js` 1:0–9:1에 정의된 함수 | [REA] trace_javascript_semantics `ev_5aab8cf4…`, 노드 `toCsv` (csv.js) |
| `main.js` 4행에서 `require("./csv.js")` 결과를 구조 분해해 `toCsv`를 꺼냄 | [REA] `ev_74e36cd9…` destructure `/toCsv` (main.js 4:8–4:13). 단 REA는 receiver를 미해결(ambiguous-target)로 남김 → 연결 자체는 [SRC]로 확인 |
| IPC 채널 `notes:export`가 main 핸들러 1개, renderer 송신 1개로 짝지어짐 | [REA] trace_application_feature `ev_eab00931…` (seed 1건, 30 노드/41 엣지, complete-within-source) |
| 핸들러는 `toCsv(notes)` 결과를 `downloads/notes.csv`에 `"utf8"`로 `writeFileSync`하고 경로를 반환 | [SRC] main.js 8–12 |
| 실제 입력은 `[{ id: 1, title: "First note" }]` 고정 배열 | [SRC] main.js 6 |
| toCsv 본문의 멤버 호출(6행 `notes.map`, 4–7행 `[...].join`)은 호출 대상 미해결 | [REA] unknown `dynamic-call: Unsupported MemberExpression call target` ×2 → 아래 규칙은 [SRC] |

REA는 정적 분석만 수행했으며 실행을 관찰하지 않았습니다.

## 2. 입력 규칙

- I1 [SRC] 인자 1개: `notes` 배열(`.map`을 가진 배열). 각 요소에서 `id`, `title` 속성만 읽음. 다른 속성은 무시.
- I2 [SRC] 입력 검증 없음. 배열이 아니면 `.map` 부재로 TypeError.
- I3 [추론] 요소가 `null`/`undefined`이면 속성 접근에서 TypeError.

## 3. 출력 규칙

- O1 [SRC] 반환값은 문자열. 첫 줄은 리터럴 헤더 `id,title`.
- O2 [SRC] 요소마다 한 줄: `<id>,"<title 이스케이프>"`.
- O3 [SRC] `id`는 따옴표·이스케이프 없이 템플릿 리터럴로 문자열화(ToString). 쉼표가 있어도 그대로 → `undefined`면 `undefined`, `null`이면 `null`.
- O4 [SRC] `title`은 `String(title)`로 변환 후 모든 `"`를 `""`로 바꾸고 전체를 `"`로 감쌈. **항상** 감쌈(필요 여부 판단 없음). `undefined`→`"undefined"`, `null`→`"null"`.
- O5 [SRC] 쉼표, 줄바꿈(`\n`, `\r`), 한글 등 다른 문자는 변환 없이 그대로 따옴표 안에 들어감.
- O6 [SRC] 줄 구분자는 `\n`(LF), CRLF 아님. 행 순서 = 배열 순서.
- O7 [SRC] 마지막 줄 뒤에도 `\n` 하나를 붙임. 빈 배열 → `"id,title\n"`.
- O8 [SRC/추론] BOM 없음. 파일 저장 시 UTF-8 인코딩(main.js의 `"utf8"`).

## 4. 경계 사례 [추론]

- E1 `title`이 Symbol이면 `String()`으로 `"Symbol(x)"`가 되지만, `id`가 Symbol이면 템플릿 리터럴에서 TypeError.
- E2 희소 배열의 빈 슬롯은 빈 줄(`""`)이 됨(map이 구멍을 보존 → 스프레드가 undefined로 → join이 빈 문자열로).
