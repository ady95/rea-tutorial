// compare.test.mjs — 원본 IPC 처리기(memo:summarize)와 재구현 summarize.mjs 를 같은 입력으로 비교한다.
// 실행: node --test
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { loadOriginal } from "./harness.mjs";
import { summarize } from "./summarize.mjs";

const CHANNEL = "memo:summarize";
let original;

before(async () => {
  original = await loadOriginal();
  assert.deepEqual(original.channels, [CHANNEL], "원본이 등록한 IPC 채널");
});

/** 원본과 재구현을 같은 입력으로 호출해 값과 속성 순서까지 비교한다. */
async function compare(input) {
  const expected = await original.invoke(CHANNEL, input);
  // 재구현 결과도 IPC 를 거친 것처럼 직렬화해 비교한다.
  const actual = structuredClone(summarize(input));
  assert.deepStrictEqual(actual, expected);
  assert.equal(JSON.stringify(actual), JSON.stringify(expected), "속성 순서까지 동일");
  return expected;
}

// 결정적 의사난수(재현 가능한 퍼즈 입력용)
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

const cases = {
  // 빈 입력과 비문자열
  "빈 문자열": "",
  "null": null,
  "undefined": undefined,
  "숫자": 42,
  "객체": { a: 1 },
  "배열": ["#a", "#b"],
  "불리언": false,

  // 줄바꿈 종류
  "LF": "one\ntwo\nthree",
  "CRLF": "one\r\ntwo\r\nthree",
  "LF/CRLF 혼합": "one\ntwo\r\nthree\n",
  "CR 단독": "one\rtwo\rthree",
  "끝 줄바꿈 반복": "a\n\n\n",
  "CRLF 빈 줄 반복": "\r\n\r\n\r\n",
  "줄바꿈만": "\n",

  // 공백만 있는 줄
  "공백만 있는 줄": "a\n   \n\t\t\nb",
  "NBSP·전각 공백 줄": "a\n  \n　\nb",
  "CRLF + 공백 줄": "a\r\n \t \r\nb\r\n",
  "공백만": "   \t  ",
  "제로폭 공백 줄": "a\n​\nb",
  "BOM·수직탭": "﻿a\vb\fc",

  // 한글·영문 태그, 대소문자
  "한글 태그": "#메모 #할일 #메모 #일정",
  "영문 태그": "#todo #idea #todo",
  "한영 혼합 태그": "회의 #Meeting #회의 #meeting #회의록 #회의",
  "대소문자 통합": "#Todo #TODO #todo #ToDo",
  "특수 대소문자": "#İ #I #i #ß #SS #ΣΣ",
  "숫자·밑줄 태그": "#2024 #_private #v2_final #٣٤",
  "태그 경계": "##x #x#y a#b #-no #é #é email@x.com#tag",
  "조합형 한글": "#가 #가 #가",
  "이모지 뒤 태그": "#😀 #ok😀",
  "태그 없음": "# # ## 그냥 텍스트",

  // 동점 정렬
  "동점 사전순": "#b #a #c #d #a #b",
  "동점 4개 이상": "#delta #alpha #charlie #bravo",
  "동점 코드유닛 순서": "#가 #Z #z #a #1 #_ #é",
  "동점 대소문자 병합 후": "#B #b #A #a #C",
  "count 우선": "#z #z #z #a #a #m",
  "동점 접두어": "#ab #a #abc #a #ab #abc",
};

for (const [name, input] of Object.entries(cases)) {
  test(`동일 결과: ${name}`, async () => {
    await compare(input);
  });
}

test("readingMinutes 경계 (0, 1, 199, 200, 201, 400, 401 단어)", async () => {
  for (const n of [0, 1, 199, 200, 201, 400, 401]) {
    const r = await compare("word ".repeat(n));
    assert.equal(r.words, n);
  }
});

test("긴 텍스트: 약 10만 단어, 다양한 줄바꿈과 태그", async () => {
  const rand = rng(20261210);
  const words = ["메모", "note", "회의", "TODO", "idea", "일정", "x", "가나다"];
  const tags = ["#메모", "#Todo", "#todo", "#회의", "#idea", "#IDEA", "#일정", "#a", "#b"];
  const seps = [" ", " ", " ", "\t", "\n", "\r\n", "\n   \n", "　"];
  let s = "";
  for (let i = 0; i < 100_000; i++) {
    s += rand() < 0.1 ? tags[Math.floor(rand() * tags.length)] : words[Math.floor(rand() * words.length)];
    s += seps[Math.floor(rand() * seps.length)];
  }
  const r = await compare(s);
  assert.ok(r.words > 90_000);
  assert.ok(r.readingMinutes > 450);
});

test("긴 단일 줄과 긴 태그", async () => {
  await compare("#" + "가".repeat(50_000) + " " + "a".repeat(200_000));
});

test("퍼즈: 무작위 입력 300개", async () => {
  const rand = rng(7);
  const alphabet = ["a", "B", "가", "#", "#", " ", "\n", "\r", "\r\n", "\t", "_", "1", " ", "́", "İ", "-", "　"];
  for (let i = 0; i < 300; i++) {
    const len = Math.floor(rand() * 80);
    let s = "";
    for (let j = 0; j < len; j++) s += alphabet[Math.floor(rand() * alphabet.length)];
    await compare(s);
  }
});
