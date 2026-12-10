# Memo Stats — 메모 통계 기능 요구사항

대상 산출물: `memo-bin/app.asar` (SHA-256 `a4cf334833b8b363f95df9a83a373366291c61edf84251c2585902ab09eefcc6`)
목표: 메모 텍스트 통계 기능을 Electron 없이 동작하는 독립 Node.js ES 모듈 `summarize.mjs` 로 재구현한다.

## 근거 표기

각 요구사항 끝의 태그는 근거의 종류를 나타낸다.

| 태그 | 의미 |
|---|---|
| **[REA]** | REA 정적 분석 결과(Evidence ID 인용). 실행 관찰이 아니라 AST 기반 정적 관찰이다. |
| **[CODE]** | 번들·압축된 `main.js`(SHA-256 `3e02cf38…131ccf`)나 `preload.js` 를 사람이 직접 읽어 확인한 것. |
| **[OBS]** | 하네스(`harness.mjs`)로 원본 main 코드를 실제로 실행해 관찰한 출력. |
| **[INFER]** | 위 근거에서 추론한 것(의도, JavaScript 의미론에서 따라 나오는 결과 등). 직접 관찰한 사실이 아니다. |

REA Evidence:
- `ev_00b48c72e5748d63b3723020f4cfb96ffe0af18f8745886f016ab2048f9c5bc2`: `analyze_javascript_application` 전체 결과(소스 3개, 구문 분석 완료, application coverage `complete`, semantic coverage `unknown`)
- `ev_4b87ab53584dccbed80c5cce79649b764c79fbddcc3a18cae53e3432fa824e8a`: IPC 채널, IPC 처리기, contextBridge 사실 페이지
- `ev_d573d12c9c6a9f69cecb5eccd17269b80c84da41c256fd0783778bc02c13a9c1`: Electron 역할(main/preload/BrowserWindow) 사실 페이지

---

## 1. 호출 경로(IPC)

- **R1.1** 통계 기능은 IPC 채널 `memo:summarize` 하나로 제공된다. **[REA]** ev_4b87…: `ipc-handler`, channel `memo:summarize`, mode `handle`, side `main`, 위치 `main.js` 1:676–1:699, handler_kind `inline-function`. 앱 전체에서 리터럴 IPC 채널은 이것 하나다(summary: literal_channels 1, main_handlers 1, dynamic_channel_operations 0).
- **R1.2** 렌더러는 preload가 `contextBridge.exposeInMainWorld` 로 노출한 `window.memo.summarize(text)` 를 호출하고, 이 함수는 `ipcRenderer.invoke("memo:summarize", text)` 로 전달한다. **[REA]** ev_4b87…: `context-bridge-api` api_key `memo`, members `["summarize"]`, world `main`; `ipc-channel` mode `invoke`, side `renderer`, `preload.js` 4:23–4:65.
- **R1.3** 요청-응답(invoke/handle) 방식이며, main 처리기의 반환값이 그대로 렌더러에 Promise 결과로 전달된다. **[REA]** (mode handle/invoke 쌍, paired_renderer_transmissions 1) + **[INFER]** Electron 의미론.
- **R1.4** 처리기는 첫 번째 인자(IPC 이벤트 객체)를 사용하지 않는다. 발신자 검증은 없다. **[CODE]** + **[REA]** (sender_validation_observations 0).
- **R1.5** 렌더러는 `<textarea id="memo">` 의 `value` 를 그대로 보낸다. 결과는 `"{lines}줄 · {words}단어 · 약 {readingMinutes}분 · #tag(count) …"` 형식으로 표시된다. **[CODE]** (`renderer.js`, `index.html`). 표시는 재구현 범위 밖이다.

## 2. 모듈 인터페이스(재구현 대상)

- **R2.1** `summarize.mjs` 는 ES 모듈이며 이름 있는 export `summarize` 를 제공한다. 기본(default) export로도 같은 함수를 내보낸다. **[INFER]** 설계 선택.
- **R2.2** `summarize(input)` 는 **동기** 함수로, IPC 처리기와 같은 결과 객체를 반환한다. **[CODE]** 원본 계산 함수는 동기이며 처리기는 그 반환값을 그대로 돌려준다.
- **R2.3** 외부 패키지나 Electron에 의존하지 않는다(Node.js 내장 기능만 사용). **[INFER]** 프로젝트 목표.

## 3. 입력

- **R3.1** 입력 정규화: 입력이 `null` 또는 `undefined` 이면 빈 문자열 `""` 로 본다. 그 외 값은 JavaScript `String(value)` 로 문자열로 바꾼다. 예: `42` → `"42"`, `{a:1}` → `"[object Object]"`. **[CODE]** 처리기 본문에서 nullish 병합 후 `String(...)` 변환. **[OBS]** `null`/`undefined` → 빈 문자열 결과, `{a:1}` → words 2.
- **R3.2** 그 밖의 입력 검증, 길이 제한, 오류 처리는 없다. **[CODE]**

## 4. 출력

결과는 정확히 다음 네 속성을 이 순서로 가진 일반 객체다. **[CODE]** **[OBS]**

```
{ lines: number, words: number, readingMinutes: number, tags: Array<{ tag: string, count: number }> }
```

- **R4.1 `lines`**: 비어 있지 않은 줄의 수.
  - 줄 구분자는 LF(`\n`) 또는 CRLF(`\r\n`)다. CR 하나(`\r`)만으로는 줄이 나뉘지 않는다. **[CODE]** 분할 정규식은 "선택적 CR 뒤의 LF" 형태다. **[OBS]** `"a\rb"` → lines 1.
  - 줄 하나를 `String.prototype.trim()` 한 결과가 빈 문자열이면 세지 않는다. 즉 공백만 있는 줄(스페이스, 탭, NBSP, U+3000 등 `trim` 이 지우는 문자)은 제외된다. **[CODE]**
  - 빈 입력은 0이다. **[OBS]**
- **R4.2 `words`**: 입력 전체를 JavaScript 정규식 `\s+`(공백 문자 한 개 이상의 연속)로 나눈 뒤 빈 조각을 버린 조각 수.
  - `\s` 는 ECMAScript 정의를 따른다. 스페이스, 탭, `\r`, `\n`, `\v`, `\f`, U+00A0(NBSP), U+3000, U+FEFF, Unicode Zs 범주 등을 포함하며, U+200B(zero width space)는 포함하지 않는다. **[CODE]** + **[INFER]** ECMAScript 의미론. **[OBS]** `"a b　c​d"` → words 3.
  - 앞뒤 공백 때문에 생기는 빈 조각은 세지 않는다. 빈 입력은 0이다. **[CODE]** **[OBS]**
  - `#태그` 도 단어로 센다. 태그 여부와 무관하게 공백으로 구분된 토큰이면 된다. **[CODE]**
- **R4.3 `readingMinutes`**: `max(1, ceil(words / 200))`. 빈 입력이어도 최소 1이다. **[CODE]** **[OBS]** 200단어 → 1, 201단어 → 2, 0단어 → 1. 분당 200단어 읽기 속도를 가정한 것으로 보인다. **[INFER]**
- **R4.4 `tags`**: 해시태그 빈도 상위 최대 3개.
  - **추출**: `#` 바로 뒤에 Unicode 문자(`\p{L}`), Unicode 숫자(`\p{N}`), 밑줄(`_`) 중 하나 이상이 연속된 부분을 태그로 본다. 태그 이름은 `#` 를 뺀 그 연속 부분이다. 정규식 기준으로 `/#([\p{L}\p{N}_]+)/gu` 와 같은 의미이며 `u` 플래그를 사용한다(코드 포인트 단위). **[CODE]**
    - 앞 문자에 대한 조건은 없다. 단어 중간의 `#` 도 태그를 시작한다. 예: `"#x#y"` → `x`, `y`. **[CODE]** **[OBS]**
    - 겹치지 않게 왼쪽부터 순서대로 찾는다. `"##x"` 에서 첫 `#` 뒤에는 허용 문자가 없으므로 둘째 `#` 에서 `x` 가 추출된다. **[OBS]**
    - 결합 문자(`\p{M}`, 예: U+0301)와 하이픈 등은 허용 문자가 아니므로 거기서 태그가 끝난다. `"#é"` → `e`, `"#-a"` → 태그 없음. **[OBS]**
    - 한글 완성형 음절과 한글 자모(U+1100 계열)는 모두 `\p{L}` 이다. **[INFER]** Unicode 범주. **[OBS]**
  - **정규화**: 태그 이름에 `String.prototype.toLowerCase()`(로캘 무관)를 적용한다. 그 밖의 Unicode 정규화(NFC 등)는 하지 않는다. **[CODE]**
    - 따라서 `#Todo` 와 `#todo` 는 같은 태그다. **[OBS]**
    - `İ`(U+0130)는 `"i̇"`(2 코드 유닛)로 바뀌어 `#I` → `i` 와 다른 태그가 된다. `ß` 는 그대로다. **[OBS]**
    - 완성형 `가`(U+AC00)와 조합형 `ᄀ+ᅡ`(U+1100 U+1161)는 다른 태그다. **[OBS]**
  - **집계**: 정규화된 태그 이름별 출현 횟수를 센다. **[CODE]**
  - **정렬**: (1) `count` 내림차순, (2) 같으면 `tag` 오름차순. 비교는 JavaScript 문자열 `<` / `>` 연산자, 즉 **UTF-16 코드 유닛 순서**다. `localeCompare` 나 `Intl.Collator` 는 사용하지 않는다. **[CODE]** 그 결과 숫자 `"1"`(0x31) < `"_"`(0x5F) < 라틴 소문자 < `"é"`(0xE9) < 한글이다. **[OBS]**
  - **자르기**: 정렬 뒤 앞에서 최대 3개를 반환한다. 태그가 없으면 빈 배열이다. **[CODE]**
  - 각 원소는 `{ tag, count }` 두 속성만 이 순서로 가진다. **[CODE]**

## 5. 비기능

- **R5.1** 순수 함수다. 파일, 네트워크, 전역 상태를 건드리지 않는다. **[CODE]**
- **R5.2** 긴 입력(수십만 자)도 선형에 가까운 시간에 처리해야 한다. **[INFER]** 원본은 정규식 분할과 해시맵 집계만 사용한다.
- **R5.3** 결과는 `structuredClone` 가능한 일반 데이터여야 한다(IPC로 직렬화되므로). **[INFER]**

## 6. 확인된 예시 (원본 실행 결과, [OBS])

| 입력(JS 문자열 리터럴) | 결과 |
|---|---|
| `""` | `{"lines":0,"words":0,"readingMinutes":1,"tags":[]}` |
| `null` | `{"lines":0,"words":0,"readingMinutes":1,"tags":[]}` |
| `42` (number) | `{"lines":1,"words":1,"readingMinutes":1,"tags":[]}` |
| `"첫 줄 #Todo\r\n\r\n   \n둘째 줄 #todo #메모 #b #a"` | `{"lines":2,"words":9,"readingMinutes":1,"tags":[{"tag":"todo","count":2},{"tag":"a","count":1},{"tag":"b","count":1}]}` |
| `"a\rb"` | `{"lines":1,"words":2,"readingMinutes":1,"tags":[]}` |
| `"a b　c​d"` | `{"lines":1,"words":3,"readingMinutes":1,"tags":[]}` |
| `"#b #a #c #d #a #b"` | `{"lines":1,"words":6,"readingMinutes":1,"tags":[{"tag":"a","count":2},{"tag":"b","count":2},{"tag":"c","count":1}]}` |
| `"##x #x#y #_ #1 #é #é #-a"` | `{"lines":1,"words":7,"readingMinutes":1,"tags":[{"tag":"x","count":2},{"tag":"1","count":1},{"tag":"_","count":1}]}` |
| `"#İ #I #ß"` | `{"lines":1,"words":3,"readingMinutes":1,"tags":[{"tag":"i","count":1},{"tag":"i̇","count":1},{"tag":"ß","count":1}]}` |
| `"w ".repeat(201)` | `{"lines":1,"words":201,"readingMinutes":2,"tags":[]}` |

## 7. 범위 밖 / 미확인

- 창 생성(640×480, preload 지정), `index.html` 로드, 렌더러 표시 문자열은 재구현하지 않는다. **[CODE]**
- REA semantic coverage 는 `unknown`(semantic unknown 220건)이다. 계산 규칙은 REA가 아니라 [CODE]와 [OBS]로 확정했다.
- 원본은 Electron 런타임에서 직접 실행해 관찰하지 않았다. [OBS]는 가짜 `electron` 모듈을 쓰는 Node.js 하네스에서 관찰한 것이다. 원본 처리기가 Electron API 없이 순수 계산만 하므로 차이는 없을 것으로 본다. **[INFER]**
