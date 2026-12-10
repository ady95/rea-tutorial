# Memo Stats — 메모 통계 기능 요구사항

대상 아티팩트: `memo-bin/app.asar`
SHA-256 `a4cf334833b8b363f95df9a83a373366291c61edf84251c2585902ab09eefcc6`
(package.json: `memo-stats` 1.0.0, `main: main.js`)

## 근거 표기

| 표기 | 의미 |
|---|---|
| **[REA]** | REA 정적 분석 결과(Evidence ID 인용). 실행 관찰이 아니라 코드에서 정적으로 뽑아낸 사실. |
| **[CODE]** | ASAR에서 추출한 번들/압축 코드(`main.js`, `preload.js`, `renderer.js`)를 직접 읽고 확인한 것. |
| **[INF]** | 위 두 근거와 JavaScript 표준 의미론으로부터 추론한 것. 원본을 실행해 확인할 대상(→ compare.test.mjs). |

사용한 REA Evidence

- `ev_932b40fce4238224ac27dde54e5b8ed3e2cb8bbe0493d794dd5e07ba451a6f08` — `analyze_javascript_application` 전체 결과(JS 3개 모두 파싱 완료, 구문 커버리지 complete, 시맨틱 커버리지 unknown·미해결 220건).
- `ev_2aeeffe234c7cd3e325dadf5d7a6d5bdf03f9667dd0bc4aba91bebc904995236` — IPC 채널 fact 그룹: `handle memo:summarize` 1건, `invoke memo:summarize` 1건.
- `ev_791fe87c5af473947c44a0ad84e31ffdfa71ca1077a972b9bae4a1385b76bbdd` — `memo:summarize` 채널 시드에서 출발한 기능 추적(노드 28개, 엣지 36개, 끝 경로 1개, 소스 그래프 기준 complete).

ASAR 내부 파일: `index.html`, `main.js`, `package.json`, `preload.js`, `renderer.js`. 압축(minify)된 파일은 `main.js` 하나이고, preload/renderer는 그대로 읽을 수 있다. **[CODE]**

---

## R1. IPC 채널과 호출 경로

| ID | 요구사항 | 근거 |
|---|---|---|
| R1.1 | 통계 기능은 IPC 채널 **`memo:summarize`** 하나로 노출된다. 메인 프로세스가 `ipcMain.handle`로 처리기를 등록하고, 렌더러 쪽은 `ipcRenderer.invoke`로 부른다. 앱 전체에서 리터럴 채널은 이것 하나이고 동적 채널은 없다. | **[REA]** ev_2aeeffe…, 분석 요약(literal_channels 1, dynamic 0, main_handlers 1, paired 1) · **[CODE]** main.js, preload.js |
| R1.2 | preload가 `contextBridge.exposeInMainWorld("memo", { summarize(text) })`로 공개하고, `window.memo.summarize(text)`는 `invoke("memo:summarize", text)` 결과(Promise)를 그대로 돌려준다. | **[REA]** 분석 요약(context_bridge_apis 1, exposed_api_members 1) · **[CODE]** preload.js |
| R1.3 | 렌더러는 `#memo` 입력란의 값을 보내고, 결과를 `"{lines}줄 · {words}단어 · 약 {readingMinutes}분 · {tags}"` 형식으로 표시한다. 여기서 `{tags}`는 각 태그를 `#tag(count)`로 쓴 뒤 공백 하나로 이은 문자열이다. 이 표시는 UI 쪽 일이라 재구현 범위가 아니다. | **[CODE]** renderer.js |
| R1.4 | 처리기는 첫 인자(IPC 이벤트)를 쓰지 않는다. 보낸 쪽(sender)을 검증하지 않는다. | **[REA]** sender_validation_observations 0 · **[CODE]** main.js |
| R1.5 | 처리기는 동기 함수이고 순수 객체를 반환한다. 렌더러는 Electron IPC 직렬화(structured clone)를 거친 사본을 받는다. | **[CODE]** · **[INF]** Electron `handle` 의미론 |

## R2. 입력

| ID | 요구사항 | 근거 |
|---|---|---|
| R2.1 | 입력은 인자 1개(메모 본문)다. | **[CODE]** preload.js, main.js |
| R2.2 | 처리기는 계산 전에 인자를 `String(arg ?? "")`로 바꾼다. 그래서 `undefined`/`null`은 빈 문자열이 되고, 숫자 등 다른 값은 `String()` 변환 결과로 계산된다. | **[CODE]** main.js |

## R3. 출력

객체 `{ lines, words, readingMinutes, tags }`. 키는 이 순서로 생성된다. **[CODE]**

| 필드 | 타입 | 근거 |
|---|---|---|
| `lines` | 0 이상 정수 | **[CODE]** |
| `words` | 0 이상 정수 | **[CODE]** |
| `readingMinutes` | 1 이상 정수 | **[CODE]** |
| `tags` | `{ tag: string, count: number }` 배열, 최대 3개 | **[CODE]** |

## R4. 계산 규칙

### R4.1 줄 수 `lines` — **[CODE]**

1. 텍스트를 정규식 `/\r?\n/`로 나눈다. LF와 CRLF는 모두 줄 구분자다.
2. 앞뒤 공백을 `String.prototype.trim()`으로 지웠을 때 빈 문자열이 되는 조각은 뺀다(빈 줄, 공백·탭만 있는 줄).
3. 남은 조각의 개수가 `lines`다.

추론 **[INF]**
- 단독 CR(`\r`, 구형 Mac 줄바꿈)은 줄 구분자가 아니다. `"a\rb"`는 1줄이다.
- `trim()`은 유니코드 공백(NBSP U+00A0, 전각 공백 U+3000, BOM U+FEFF 등)도 지우므로, 그런 문자만 있는 줄도 세지 않는다.
- 빈 문자열은 0줄이다.

### R4.2 단어 수 `words` — **[CODE]**

1. 텍스트를 정규식 `/\s+/`(유니코드 공백 문자의 연속)로 나눈다.
2. 빈 조각(앞뒤 공백 때문에 생기는 것)은 뺀다.
3. 남은 조각의 개수가 `words`다.

추론 **[INF]**: 공백이 없는 한글 문장 `"안녕하세요반갑습니다"`는 1단어다. `#태그`도 1단어로 센다. 구두점은 단어를 나누지 않는다.

### R4.3 예상 읽기 시간 `readingMinutes` — **[CODE]**

`max(1, ceil(words / 200))`. 1분에 200단어를 기준으로 올림하고, 최솟값은 1이다. 그래서 빈 입력도 1이다.

### R4.4 태그 `tags` — **[CODE]**

1. 태그 패턴은 `#` 바로 뒤에 오는 **유니코드 문자(`\p{L}`), 숫자(`\p{N}`), 밑줄(`_`)이 1개 이상 이어진 것**이고, 가능한 한 길게 잡는다. 정규식 플래그는 `g`와 `u`다(코드 포인트 단위로 처리).
2. 잡힌 이름(`#` 제외)은 `toLowerCase()`로 소문자로 바꾼다. 로케일과 무관한 변환이다. 대소문자만 다른 태그는 같은 태그로 합친다.
3. 태그마다 등장 횟수를 센다.
4. 정렬 기준:
   - 1순위: `count` 내림차순
   - 2순위: `tag` 오름차순. 비교는 **JS 문자열 `<` / `>` 비교(UTF-16 코드 유닛 순)**이고, `localeCompare`가 아니다.
5. 앞에서부터 최대 **3개**만 남긴다.
6. 각 원소는 `{ tag, count }`이고, 태그가 없으면 빈 배열이다.

추론 **[INF]**
- `#` 앞에 무엇이 오든 상관없다. 그래서 `a#b`에서도 `b`가 잡히고, `##x`에서는 `x`가 잡힌다.
- 하이픈·마침표·결합 문자(`\p{M}`)는 태그를 끝낸다. `#foo-bar`는 `foo`가 된다.
- `#123`처럼 숫자만 있어도 태그다.
- 정렬 키가 (count, tag)로 완전히 정해지고 tag 값은 서로 다르므로, 결과는 등장 순서와 무관하다.
- UTF-16 코드 유닛 순서라서, 보조 평면 문자(서로게이트 쌍, 예: `𝐚` U+1D41A)가 U+E000 이상인 BMP 문자(예: 전각 `ａ` U+FF41)보다 **앞에** 온다. 코드 포인트 순서와는 반대다.
- 영문(ASCII)은 한글(U+AC00~)보다 앞에 온다.

## R5. 범위 밖 / 미확인

| ID | 내용 | 근거 |
|---|---|---|
| U1 | 창 생성(`BrowserWindow` 640×480, preload 지정)과 `index.html` 로드는 통계 계산과 관계없다. | **[CODE]** |
| U2 | REA 시맨틱 그래프 커버리지가 `unknown`(미해결 220건)이다. 다만 대상 코드가 855바이트라 직접 읽기로 보완했다. | **[REA]** ev_932b40… |
| U3 | 정적 분석은 실행을 관찰하지 않는다. R4의 [INF] 항목은 원본 처리기를 하네스로 실행해 비교 테스트로 확인한다. | — |
