# 7장. .NET 애플리케이션 역공학

검증 환경: REA 7.1.0 · Windows 11 · .NET SDK 10.0.401 · Claude Code 2.1.329 (claude-opus-5-5) · 2026-12-10 (macOS 26.6.2 빌드 확인)

| 경로 | 내용 | 본문 |
|---|---|---|
| dotnet-sample/ | 배송비 계산기 예제 소스 (저자 작성) | 07-2 |
| 07-5_prompt.txt | 소스 없이 DLL만으로 규칙 복원 프롬프트 | 07-5 |
| agent-output/ | 에이전트가 만든 SPEC.md, fee.mjs, compare.mjs (경로만 책 기준으로 바꿈) | 07-5 |

```powershell
cd C:/rea-labs/dotnet-sample
dotnet build -c Release -o out
mkdir C:/rea-labs/dotnet-bin
Copy-Item ./out/ShippingFee.dll, ./out/ShippingFee.runtimeconfig.json, ./out/ShippingFee.deps.json C:/rea-labs/dotnet-bin/
Copy-Item <이 폴더>/agent-output/* C:/rea-labs/dotnet-bin/
cd C:/rea-labs/dotnet-bin
node compare.mjs   # 저자 결과: 91/91 cases match (6.8.0판 33/33, 첫판 93/93)
```

macOS(dotnet-install.sh로 ~/tools/dotnet에 설치한 경우):

```bash
export DOTNET_ROOT="$HOME/tools/dotnet"; export PATH="$HOME/tools/dotnet:$PATH"
cd ~/rea-labs/dotnet-sample && dotnet build -c Release -o out
mkdir -p ~/rea-labs/dotnet-bin
cp out/ShippingFee.dll out/ShippingFee.runtimeconfig.json out/ShippingFee.deps.json ~/rea-labs/dotnet-bin/
```

macOS에서 compare.mjs를 쓰려면 파일 안의 DOTNET 경로와 C:/rea-labs 경로를 바꿔야 합니다.
