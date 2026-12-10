# ShippingFee.dll 동작 명세

대상: `ShippingFee.dll` (SHA-256 `c81bf845ca43cd229434663e07657da58f9757c710ba3b543c13218e07003663`, MVID `8a946d53-b272-4ce6-b61e-b89b3fddc14d`, .NETCoreApp v10.0, IL-only)

근거 Evidence:
- `ev_a36d6c13…1226` — inspect_managed_artifact (어셈블리 식별, 엔트리포인트 `0x06000001`)
- `ev_7ec4e215…fd2e` — inspect_managed_members (메서드 3개의 CIL, #US 문자열, 호출 대상)

표기: **[관찰]** = REA Evidence의 CIL/메타데이터에서 직접 확인. **[추론]** = CIL 의미나 .NET 런타임 동작 지식으로 도출했고 REA가 실행하며 관찰한 것은 아님.

## 1. 계산 메서드 `ReaLab.Shipping.ShippingCalculator.CalculateFee(int weightGrams, string zone, bool express) : int` (토큰 0x06000003)

| # | 규칙 | 근거 |
|---|------|------|
| C1 | `weightGrams <= 0`이면 `ArgumentOutOfRangeException("weightGrams")`를 던진다. | [관찰] IL 0–14: `ldarg.0; ldc.i4.0; bgt.s 15` → `ldstr "weightGrams"; newobj ArgumentOutOfRangeException(string); throw` |
| C2 | 기본 요금: `zone == "domestic"` → 3000, `"jeju"` → 6000, `"overseas"` → 15000 | [관찰] IL 15–78: `String.op_Equality` 비교 3번, 상수 3000/6000/15000를 local 2에 저장 |
| C3 | 그 밖의 zone(null 포함)은 `ArgumentException("unknown zone", "zone")`을 던진다. | [관찰] IL 80–95. null도 같은 경로로 간다는 것은 [추론](op_Equality(null,"…")는 false) |
| C4 | 문자열 비교는 대소문자를 구분하는 서수(ordinal) 비교다. `"Domestic"`이나 `" jeju"`는 C3으로 간다. | [관찰] 호출 대상이 `System.String::op_Equality`. 이것이 ordinal이라는 것은 .NET 의미론 [추론] |
| C5 | 추가 단위 `n = Math.Max(0, (weightGrams - 1) / 1000)` | [관찰] IL 96–112: `ldc.i4.0; ldarg.0; ldc.i4.1; sub; ldc.i4 1000; div; call Math.Max(int,int)` |
| C6 | `/`는 0 방향으로 버리는 int32 정수 나눗셈이다. 그래서 1–1000g → 0단위, 1001–2000g → 1단위가 된다(1kg마다 계단식). | `div` opcode는 [관찰], 버림 의미론은 ECMA-335 [추론]. C1 때문에 `weight ≥ 1`이므로 Max(0,…)는 실제로 아무 효과가 없다 [추론] |
| C7 | `fee = base + n * 1000` | [관찰] IL 113–121: `ldloc.0; ldc.i4 1000; mul; add; stloc.1` |
| C8 | `express == true`이면 `fee = fee * 3 / 2`(곱한 뒤 정수 나눗셈으로 버림). | [관찰] IL 122–130: `ldarg.2; brfalse.s; ldloc.1; ldc.i4.3; mul; ldc.i4.2; div` |
| C9 | 산술은 unchecked int32라서 오버플로가 나면 예외 없이 랩어라운드된다. | [관찰] opcode가 `mul.ovf`/`add.ovf`가 아닌 `mul`/`add`/`sub`. 랩어라운드 결과값은 [추론] |
| C10 | 반환값은 `fee`(int32)다. | [관찰] IL 131–132 |

## 2. 진입점 `Program.<Main>$(string[] args) : int` (토큰 0x06000001)

| # | 규칙 | 근거 |
|---|------|------|
| M1 | `args.Length < 2`이면 `usage: ShippingFee <weightGrams> <zone> [express]`를 stdout에 출력하고 종료 코드 1을 반환한다. | [관찰] IL 0–17 (`ldc.i4.2; bge.s`, `Console.WriteLine`, `ldc.i4.1; ret`) |
| M2 | `weight = int.Parse(args[0])`, `zone = args[1]` | [관찰] IL 18–29 |
| M3 | `express = args.Length > 2 && args[2] == "express"`(ordinal 비교). 그 외 값이나 4번째 이후 인자는 무시한다. | [관찰] IL 30–52. 무시된다는 것은 [추론](참조하는 인덱스가 없음) |
| M4 | `fee=<fee>`를 출력하고 0을 반환한다. | [관찰] 보간 문자열 `"fee="` + `AppendFormatted<int>`, `ldc.i4.0; ret` |
| M5 | `int.Parse`는 기본 `NumberStyles.Integer`를 쓴다. 앞뒤 공백과 앞쪽 부호 `+`/`-`를 허용하고, 소수점·천 단위 구분자·16진수는 거부한다(FormatException). int32 범위를 넘으면 OverflowException을 던진다. | 호출 대상 `Int32::Parse(string)`은 [관찰]. 허용 문법은 .NET 문서 지식이라 [추론](현재 문화권 부호 기호도 이 범위) |
| M6 | 예외(C1, C3, M5)는 처리되지 않는다. 런타임이 stderr에 `Unhandled exception. …`을 출력하고 0이 아닌 코드로 종료한다. | 예외 처리 영역이 0개인 것은 [관찰](`exception_regions: []`). 출력 형식과 종료 코드는 [추론] |
| M7 | 정수 출력에는 천 단위 구분자가 없다. | [추론] — `int`의 기본 서식 "G" |

## 3. 미확인 사항
- 문화권이 다른 환경에서 음수 부호 기호가 출력이나 파싱에 미치는 영향은 실행 환경에 달려 있다(이 비교에서는 확인하지 않음).
- 랩어라운드(C9)는 극단적인 입력에서만 나타난다. 일반 요금은 `base + n*1000 > 2147483647`일 때 랩어라운드된다(overseas는 weight ≥ 2,147,469,001). express는 `fee*3`이 int32를 넘을 때 랩어라운드된다(fee > 715,827,882).

## 4. 실행 비교로 확인된 것 (compare.mjs, 91/91 일치)
- M6: 처리되지 않은 예외의 종료 코드는 Windows에서 3762504530(0xE0434352)이었다. 명세 작성 시점에는 [추론]이었다.
- C9: `2147483647 domestic` → `fee=-2147481296`. 랩어라운드를 실행으로 확인했다.
