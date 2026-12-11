# 10장. REA를 이용한 소프트웨어 기능 재구현 프로젝트

검증 환경: REA 7.1.0 · Windows 11 · Node.js 24.22.1 · esbuild 0.25.10 · @electron/asar 3.4.1 · Claude Code 2.1.329 (claude-opus-5-5) · 2026-12-10
(빌드 명령은 macOS 26.6.2에서도 확인. 첫판(REA 6.4.0)의 결과물은 태그 book-rea-6.4.0, 6.8.0판의 결과물은 브랜치 rea-6.8.0에 있습니다.)

| 경로 | 내용 | 본문 |
|---|---|---|
| memo-stats/ | Memo Stats 앱 소스 (저자 작성) | 10-1 |
| 10-1_prompt.txt | 종합 프로젝트 프롬프트 | 10-1 |
| memo-reimpl/ | 실행 1(프롬프트 그대로): REQUIREMENTS.md, summarize.mjs, harness.mjs, compare.test.mjs | 10-2 ~ 10-5 |
| 10-3_prompt_separated.txt | 실행 2: 2단계를 하위 에이전트에게 맡기도록 한 문장을 더한 프롬프트 | 10-3 |
| memo-reimpl-separated/ | 실행 2의 결과물 (본문의 작업 폴더 이름은 memo-reimpl2) | 10-3, 10-5 |
| AUDIT-10-3.md | 실행 1·2의 도구 호출 감사 요약 (하위 에이전트 호출 목록, 원시 기록 해시) | 10-3 |
| mutate710.mjs, mutate-template.mjs | 저자의 변이 검증 스크립트. 기준 구현(mutate-template.mjs)에 변이를 하나씩 넣어 summarize.mjs를 바꾼 뒤 테스트 실행 | 10-5 |
| mutate10.mjs | 6.8.0판의 변이 검증 스크립트 (재구현 코드의 문자열을 바꾸는 방식이라 7.1.0 결과물에는 맞지 않음) | 10-5 |

Windows (PowerShell):

```powershell
cd C:/rea-labs/memo-stats
mkdir dist
npx -y esbuild@0.25.10 src/main.js --bundle --platform=node --format=cjs --external:electron --minify --outfile=dist/main.js
Copy-Item src/preload.js, src/renderer.js, src/index.html dist/
Set-Content -Path dist/package.json -Encoding ascii -Value '{ "name": "memo-stats", "version": "1.0.0", "main": "main.js" }'
mkdir release
npx -y @electron/asar@3.4.1 pack dist release/app.asar
mkdir C:/rea-labs/memo-bin
Copy-Item release/app.asar C:/rea-labs/memo-bin/

Copy-Item -Recurse <이 폴더>/memo-reimpl C:/rea-labs/
Copy-Item -Recurse <이 폴더>/memo-reimpl-separated C:/rea-labs/memo-reimpl2
cd C:/rea-labs/memo-reimpl
node --test   # 저자 결과: tests 69, pass 69
cd <이 폴더>
node mutate710.mjs C:/rea-labs/memo-reimpl    # 저자 결과: 14/14 caught
node mutate710.mjs C:/rea-labs/memo-reimpl2   # 저자 결과: 13/14 caught (코드 포인트 정렬 변이를 놓침)
```

macOS (bash):

```bash
cd ~/rea-labs/memo-stats
mkdir dist
npx -y esbuild@0.25.10 src/main.js --bundle --platform=node --format=cjs \
  --external:electron --minify --outfile=dist/main.js
cp src/preload.js src/renderer.js src/index.html dist/
echo '{ "name": "memo-stats", "version": "1.0.0", "main": "main.js" }' > dist/package.json
mkdir release
npx -y @electron/asar@3.4.1 pack dist release/app.asar
mkdir -p ~/rea-labs/memo-bin && cp release/app.asar ~/rea-labs/memo-bin/
```

참고:

- harness.mjs는 작업 폴더 옆의 ../memo-bin/app.asar를 읽습니다. 그래서 위처럼 memo-reimpl을 C:/rea-labs 아래로 복사해 memo-bin 옆에 두고 실행합니다.
- 실행 1의 테스트는 빌드 해시를 확인하지 않아, 직접 빌드한 ASAR(3,152바이트 등)에서도 69개가 모두 통과합니다. 6.8.0판 결과물에 있던 "해시 테스트 하나가 실패할 수 있다"는 안내는 이번 결과물에는 해당하지 않습니다.
- 실행 2의 harness.mjs는 ASAR에서 꺼낸 내부 파일의 바이트를 그 ASAR 헤더에 적힌 무결성 값(integrity)과 대조합니다. 분석 당시 ASAR와 같은 빌드인지 확인하는 고정 해시 검사는 없으므로, 내용이 다른 ASAR라도 헤더가 맞으면 통과합니다(본문 10-4). 분석한 빌드와 같은지까지 보장하려면 기대하는 ASAR SHA-256을 따로 보관해 비교하는 검사를 추가해야 합니다.
- REQUIREMENTS.md에 적힌 경로는 책의 기준 경로(C:/rea-labs)로 바꿨습니다.
