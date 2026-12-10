# tagcode.exe 동작 명세

대상: `tagcode.exe` (PE x86_64, MinGW-w64 런타임), SHA-256 `0ed07aca1d73557171f3da5d6f27e59072d30b207e7a7e987f928cd84fe028b8`
분석: REA 7.1.0 / Ghidra 12.2 (정적 분석만 수행, 실행 관찰 없음)

표기: **[확인]** = REA Evidence로 직접 관찰, **[추론]** = Evidence에서 해석·추정한 내용

| # | 항목 | 내용 | 구분 | 근거 |
|---|------|------|------|------|
| 1 | 진입 함수 | 실제 로직은 `FUN_140001000`(main 역할). 포맷 문자열 0x14000e000을 참조하는 코드 0x1400010d1이 이 함수에 속함 | [확인] xrefs / [추론] main이라는 이름은 CRT 구조와 `(argc, argv)` 사용 형태로 추정 | ev_33fab884…, ev_3c440362… |
| 2 | 인자 부족 | `argc < 2`(`CMP EDI,1; JG`)이면 `puts("usage: tagcode <text>")` → stdout에 해당 문자열 + 개행, 종료 코드 1 | [확인] 디컴파일·어셈블리 / [추론] 0x14000dad0이 CRT `puts`임은 Ghidra 이름 표시 기반 | ev_3c440362…, ev_11919f5d… |
| 3 | 입력 | `argv[1]`만 사용, 나머지 인자는 무시 | [확인] `[RSI+8]`만 읽음 | ev_11919f5d… |
| 4 | 해시 초기값 | `h = 0x1234` (32비트 unsigned) | [확인] `MOV EDX,0x1234` | ev_11919f5d… |
| 5 | 바이트 처리 | 각 바이트를 **unsigned**로 확장(`MOVZX`)하여 NUL까지 순회 | [확인] | ev_11919f5d… |
| 6 | 반복식 | `t = h*31 + c` (`SHL 5; SUB` = ×31), `h = (t >> 7) ^ t`, 논리 시프트(`SHR`), 32비트 랩어라운드 | [확인] | ev_11919f5d… |
| 7 | 코드 | 비어있지 않은 입력: `code = h % 10000` (0xd1b71759 매직 곱셈 = /10000, `IMUL 0x2710`) | [확인] | ev_11919f5d… |
| 8 | 빈 문자열 | `argv[1]`이 `""`이면 루프·모듈로 없이 `code = 0x1234 (4660)`, 등급 `SILVER`로 고정 분기 | [확인] 0x14000109a 분기 / [추론] 4660은 일반 규칙으로도 SILVER라 결과는 동일 | ev_11919f5d… |
| 9 | 등급 | `code > 8999`(0x2327) → `PLATINUM`; `> 6999`(0x1b57) → `GOLD`; `>= 4000`(0xfa0, `CMOVNC`) → `SILVER`; 그 외 `BRONZE` | [확인] | ev_11919f5d…, ev_3c440362… |
| 10 | 등급 문자열 | `PLATINUM`@0x14000e014, `GOLD`@0x14000e01d, `SILVER`@0x14000e022, `BRONZE`@0x14000e029 | [확인] `GOLD`는 Ghidra 문자열 목록에 없고(4자 길이) read_bytes로 확인 | ev_fdb24436…, ev_722cc0a0… |
| 11 | 출력 | `printf("code=%04u grade=%s\n", code, grade)` 를 stdout(`__acrt_iob_func(1)`)에 출력, 종료 코드 0 | [확인] FUN_140001d90 디컴파일 / [추론] FUN_140001d90이 printf 래퍼라는 해석 | ev_46317d04… |
| 12 | 비ASCII/인코딩 | argv는 narrow(ANSI 코드 페이지) 변환 결과의 바이트를 사용 | [추론] `_configure_narrow_argv` 임포트 기반. 이번 검증은 ASCII 입력만 사용 | ev_fdb24436… |

## 미확인 사항
- `FUN_1400016a0`(main 앞 호출)은 MinGW `__main` 초기화로 추정하며 출력에 영향이 없다고 가정 [추론].
- 실행 관찰을 하지 않았으므로 동작 일치는 compare.mjs 차분 테스트로 검증함.
