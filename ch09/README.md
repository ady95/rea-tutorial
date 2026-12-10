# 9장. 네이티브 바이너리 역공학

검증 환경

- Windows (09-5): REA 7.1.0 · Windows 11 · Ghidra 12.2 · JDK 25 · Zig 0.17.0 · Claude Code 2.1.329 (claude-opus-5-5) · 2026-12-10
- macOS (09-5-1): REA 7.1.0 · macOS 26.6.2 (Apple M1) · Ghidra 12.2 (buildNatives로 디컴파일러 빌드) · JDK 25 · Apple clang 21.0.0 · Claude Code 2.1.323 (claude-opus-5-5) · 2026-12-10

첫판(REA 6.4.0, Windows)의 결과물은 태그 book-rea-6.4.0, 6.8.0판(macOS)의 결과물은 브랜치 rea-6.8.0에 있습니다.

6.8.0판 때는 저자의 Windows PC에서 스마트 앱 컨트롤이 직접 빌드한 tagcode.exe 실행을 막아 macOS에서만 실측했습니다. 7.1.0판은 이 기능을 끈 PC에서 Windows로 다시 실측했고(09-5), macOS 결과는 09-5-1에 따로 정리했습니다. 스마트 앱 컨트롤이 켜져 있다면 본문 09-2의 안내를 보세요.

| 경로 | 내용 | 본문 |
|---|---|---|
| native/tagcode.c | 태그 코드 계산기 예제 소스 (저자 작성) | 09-2 |
| 09-5_prompt.txt | 실행 파일만으로 로직 복원 프롬프트 (Windows) | 09-5 |
| agent-output/ | Windows: 에이전트가 만든 tagcode_spec.md, tagcode_re.c, compare.mjs | 09-5 |
| 09-5_prompt_macos.txt | macOS용 프롬프트 | 09-5-1 |
| agent-output-macos/ | macOS: 에이전트가 만든 tagcode_re.c, compare.mjs와 답변을 옮긴 SPEC.md | 09-5-1 |

```powershell
$env:GHIDRA_INSTALL_DIR = "C:/tools/ghidra_12.2_PUBLIC"
$env:JAVA_HOME = "C:/tools/jdk-25.0.5.1+2"
$env:REA_ANALYSIS_PROVIDER = "ghidra"
cd C:/rea-labs/native
C:/tools/zig-x86_64-windows-0.17.0/zig.exe cc -O2 -target x86_64-windows-gnu -s -o tagcode.exe tagcode.c
mkdir C:/rea-labs/native-bin
Copy-Item tagcode.exe C:/rea-labs/native-bin/
Copy-Item <이 폴더>/agent-output/* C:/rea-labs/native-bin/
cd C:/rea-labs/native-bin
C:/tools/zig-x86_64-windows-0.17.0/zig.exe cc -O2 -target x86_64-windows-gnu -o tagcode_re.exe tagcode_re.c
node compare.mjs   # 저자 결과: 총 320건: 일치 320, 불일치 0
```

컴파일러나 옵션이 다르면 실행 파일의 주소와 디컴파일 결과가 책과 달라집니다.

macOS (Apple silicon):

```bash
export GHIDRA_INSTALL_DIR="$HOME/tools/ghidra_12.2_PUBLIC"
export JAVA_HOME="$HOME/tools/jdk-25.0.5.1+2/Contents/Home"
export REA_ANALYSIS_PROVIDER=ghidra
(cd "$GHIDRA_INSTALL_DIR/support/gradle" && ./gradlew buildNatives)
mkdir -p ~/rea-labs/native ~/rea-labs/native-bin
cp native/tagcode.c ~/rea-labs/native/
clang -O2 -o ~/rea-labs/native/tagcode ~/rea-labs/native/tagcode.c
cp ~/rea-labs/native/tagcode agent-output-macos/* ~/rea-labs/native-bin/
cd ~/rea-labs/native-bin
clang -O2 -o tagcode_re tagcode_re.c
node compare.mjs   # 저자 결과: total=318 pass=318 fail=0
```
