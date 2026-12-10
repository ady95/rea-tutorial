// 원본 처리기(하네스 경유)와 재구현을 같은 입력으로 비교한다.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadOriginalMain } from './harness.mjs';
import { summarizeIpcArg, CHANNEL } from './summarize.mjs';

let original;
before(() => {
  original = loadOriginalMain();
});

/** 원본(IPC 의미론: structuredClone + Promise)과 재구현을 같은 방식으로 호출해 비교 */
async function expectSame(input) {
  const expected = await original.invoke(CHANNEL, input);
  const actual = structuredClone(await summarizeIpcArg(structuredClone(input)));
  assert.deepStrictEqual(actual, expected);
  // 키 순서까지 같아야 렌더러/직렬화 결과가 같다
  assert.deepStrictEqual(Object.keys(actual), Object.keys(expected));
  return expected;
}

// 결정적 의사 난수(재현 가능한 긴 입력용)
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0) / 2 ** 32);
}

function longText(words, seed) {
  const rand = rng(seed);
  const vocab = ['메모', 'note', 'Hello', '오늘', '회의', 'todo', '#Work', '#work', '#일정', '#UX',
    '#ux', '#a1', '#_x', 'a#b', '##double', '#foo-bar', '  ', '\t', 'end.'];
  const seps = [' ', ' ', ' ', '\n', '\r\n', '\t', '  \n  ', '\n\n', '　'];
  let out = '';
  for (let i = 0; i < words; i++) {
    out += vocab[Math.floor(rand() * vocab.length)] + seps[Math.floor(rand() * seps.length)];
  }
  return out;
}

describe('harness', () => {
  test('원본이 memo:summarize 처리기 하나만 등록한다', () => {
    assert.deepStrictEqual([...original.handlers.keys()], [CHANNEL]);
  });
  test('app.whenReady 만 호출되고 창은 만들지 않는다', () => {
    assert.deepStrictEqual(original.calls.map((c) => c[0]), ['app.whenReady']);
  });
});

describe('빈 입력과 입력 변환', () => {
  const cases = {
    '빈 문자열': '',
    undefined: undefined,
    null: null,
    '숫자 0': 0,
    '숫자 12345': 12345,
    'false': false,
    '배열': ['a #x', 'b'],
  };
  for (const [name, input] of Object.entries(cases)) {
    test(name, async () => {
      await expectSame(input);
    });
  }
  test('빈 문자열 기대값 고정', async () => {
    const r = await expectSame('');
    assert.deepStrictEqual(r, { lines: 0, words: 0, readingMinutes: 1, tags: [] });
  });
});

describe('줄바꿈 종류', () => {
  const cases = {
    LF: 'a\nb\nc',
    CRLF: 'a\r\nb\r\nc',
    '혼합 LF/CRLF': 'a\r\nb\nc\r\n',
    '단독 CR(구분자 아님)': 'a\rb\rc',
    'CR CR LF': 'a\r\r\nb',
    '끝 줄바꿈 여러 개': 'a\n\n\n',
    '줄바꿈만': '\n\r\n\n',
    'LF CR 순서': 'a\n\rb',
  };
  for (const [name, input] of Object.entries(cases)) {
    test(name, async () => {
      await expectSame(input);
    });
  }
  test('LF 와 CRLF 결과가 같다', async () => {
    const lf = await expectSame('one two\n\nthree #T\n');
    const crlf = await expectSame('one two\r\n\r\nthree #T\r\n');
    assert.deepStrictEqual(lf, crlf);
  });
});

describe('공백만 있는 줄', () => {
  const cases = {
    '스페이스/탭': 'a\n   \n\t\t\nb',
    'CRLF + 공백': 'a\r\n \t \r\nb',
    'NBSP': 'a\n  \nb',
    '전각 공백': 'a\n　\nb',
    'BOM 만': '﻿\na',
    '수직탭/폼피드': 'a\n\v\f\nb',
    '공백뿐': '     ',
    '줄 앞뒤 공백': '  hello world  \n  x  ',
  };
  for (const [name, input] of Object.entries(cases)) {
    test(name, async () => {
      await expectSame(input);
    });
  }
});

describe('태그: 한글·영문, 대소문자', () => {
  const cases = {
    '한글 태그': '#메모 #일정 #메모',
    '영문 태그': '#work #idea #work',
    '대소문자 병합': '#Work #WORK #work #wOrK',
    '한영 혼합': '#회의 #Meeting #meeting #회의 #todo',
    '숫자·밑줄': '#2024 #a_b #_ #1a',
    '구분 문자에서 끝남': '#foo-bar #baz.qux #한글!끝 #x,y',
    '# 앞에 문자': 'a#b c##d e#',
    '# 만': '# ## ### #',
    '결합 문자': '#café #été',
    'NFD 한글 자모': '#각 #각',
    '그리스·키릴 대문자': '#ΣΟΦΙΑ #σοφια #Москва #москва',
    '터키 İ': '#İstanbul #istanbul',
    '독일 ẞ': '#STRAẞE #straße',
    '전각 문자': '#ＡＢＣ #ａｂｃ',
    '이모지(태그 아님)': '#😀 #ok😀',
    '태그 3개 초과': '#a #b #c #d #e #a #b #c #a',
  };
  for (const [name, input] of Object.entries(cases)) {
    test(name, async () => {
      await expectSame(input);
    });
  }
});

describe('태그 동점 정렬', () => {
  test('동점이면 tag 오름차순(등장 순서 무관)', async () => {
    const r = await expectSame('#zeta #alpha #Mike #beta');
    assert.deepStrictEqual(r.tags.map((t) => t.tag), ['alpha', 'beta', 'mike']);
  });
  test('count 내림차순이 우선', async () => {
    const r = await expectSame('#b #a #c #c #b #c');
    assert.deepStrictEqual(r.tags, [
      { tag: 'c', count: 3 }, { tag: 'b', count: 2 }, { tag: 'a', count: 1 },
    ]);
  });
  test('영문이 한글보다 앞(코드 유닛 순)', async () => {
    const r = await expectSame('#하나 #가나 #zebra #apple');
    assert.deepStrictEqual(r.tags.map((t) => t.tag), ['apple', 'zebra', '가나']);
  });
  test('숫자 < 대문자(소문자화 후) < 밑줄 < 소문자', async () => {
    await expectSame('#b #_ #9 #A');
  });
  test('접두어 관계', async () => {
    await expectSame('#abc #ab #a #abcd');
  });
  test('보조 평면 문자 vs 전각(코드 유닛 순 ≠ 코드 포인트 순)', async () => {
    const r = await expectSame('#ａ #\u{1D41A}');
    // U+1D41A(서로게이트 0xD835..) 가 U+FF41 보다 앞
    assert.deepStrictEqual(r.tags.map((t) => t.tag), ['\u{1D41A}', 'ａ']);
  });
  test('대소문자 병합 후 동점 처리', async () => {
    await expectSame('#B #b #A #a #C #c #D');
  });
  test('역순 입력도 결과 동일', async () => {
    const tags = ['#d', '#c', '#b', '#a', '#e'];
    const a = await expectSame(tags.join(' '));
    const b = await expectSame([...tags].reverse().join(' '));
    assert.deepStrictEqual(a, b);
  });
});

describe('읽기 시간 경계', () => {
  for (const n of [1, 199, 200, 201, 399, 400, 401]) {
    test(`${n} 단어`, async () => {
      await expectSame(Array.from({ length: n }, (_, i) => `w${i}`).join(' '));
    });
  }
});

describe('긴 텍스트', () => {
  test('약 5만 단어 혼합 텍스트', async () => {
    const r = await expectSame(longText(50_000, 42));
    assert.ok(r.words > 40_000);
  });
  test('10만 줄 CRLF', async () => {
    await expectSame(Array.from({ length: 100_000 }, (_, i) => (i % 7 === 0 ? '   ' : `line ${i} #t${i % 5}`)).join('\r\n'));
  });
  test('공백 없는 긴 한글 한 덩어리', async () => {
    await expectSame('가'.repeat(200_000) + ' #끝');
  });
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    test(`무작위 시드 ${seed}`, async () => {
      await expectSame(longText(2_000, seed));
    });
  }
});
