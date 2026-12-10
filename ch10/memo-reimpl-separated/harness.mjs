// harness.mjs — 원본 Memo Stats main 프로세스 코드를 Electron 없이 실행하는 하네스.
//
// 동작:
//   1. app.asar 헤더를 직접 파싱해 package.json 의 main 엔트리(main.js)를 메모리로 읽는다.
//      (Node 는 ASAR 를 읽지 못하므로 디스크에 풀지 않고 바이트를 직접 꺼낸다.)
//   2. ASAR 헤더에 기록된 SHA-256 무결성 해시와 대조한다.
//   3. CommonJS 래퍼로 컴파일하고, require("electron") 만 가짜 모듈로 바꿔 실행한다.
//   4. 가짜 ipcMain.handle 로 등록된 처리기를 Map 에 보관하고 invoke() 로 호출한다.
//      invoke 는 실제 IPC 처럼 인자와 결과를 structuredClone 으로 직렬화한다.

import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire, Module } from "node:module";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_ASAR = path.resolve(here, "../memo-bin/app.asar");

/** ASAR 파일에서 헤더와 파일 읽기 함수를 만든다. */
export function openAsar(asarPath) {
  const buf = readFileSync(asarPath);
  // 레이아웃: [u32 4][u32 headerPickleSize][u32 ...][u32 jsonLen][json...] 이후 파일 데이터
  const headerPickleSize = buf.readUInt32LE(4);
  const jsonLen = buf.readUInt32LE(12);
  const header = JSON.parse(buf.subarray(16, 16 + jsonLen).toString("utf8"));
  const dataBase = 8 + headerPickleSize;

  function entry(relPath) {
    let node = header;
    for (const part of relPath.split("/")) {
      node = node.files?.[part];
      if (!node) throw new Error(`ASAR 에 ${relPath} 가 없습니다`);
    }
    if (node.files) throw new Error(`${relPath} 는 디렉터리입니다`);
    if (node.unpacked) throw new Error(`${relPath} 는 app.asar.unpacked 에 있어 지원하지 않습니다`);
    return node;
  }

  function read(relPath) {
    const e = entry(relPath);
    const start = dataBase + Number(e.offset);
    const bytes = buf.subarray(start, start + e.size);
    if (e.integrity?.algorithm === "SHA256") {
      const actual = createHash("sha256").update(bytes).digest("hex");
      if (actual !== e.integrity.hash) {
        throw new Error(`${relPath} 무결성 불일치: header=${e.integrity.hash} actual=${actual}`);
      }
    }
    return bytes.toString("utf8");
  }

  return { header, read };
}

/** 가짜 electron 모듈. 원본 main.js 가 쓰는 app / BrowserWindow / ipcMain 만 흉내낸다. */
function createFakeElectron() {
  const handlers = new Map();
  const windows = [];
  const ipcMain = {
    handle(channel, listener) {
      if (handlers.has(channel)) {
        // 실제 Electron 과 동일하게 중복 등록은 오류
        throw new Error(`Attempted to register a second handler for '${channel}'`);
      }
      handlers.set(channel, listener);
    },
    removeHandler(channel) {
      handlers.delete(channel);
    },
    on() {},
    once() {},
  };
  class BrowserWindow {
    constructor(options) {
      this.options = options;
      this.loaded = null;
      windows.push(this);
    }
    loadFile(file) {
      this.loaded = file;
      return Promise.resolve();
    }
    loadURL(url) {
      this.loaded = url;
      return Promise.resolve();
    }
  }
  const app = {
    whenReady: () => Promise.resolve(),
    on() {},
    quit() {},
  };
  return { module: { app, BrowserWindow, ipcMain }, handlers, windows };
}

/**
 * 원본 main 엔트리를 가짜 electron 으로 실행하고 등록된 IPC 처리기를 돌려준다.
 * @returns {{ handlers: Map<string, Function>, windows: object[], invoke: (channel: string, ...args: any[]) => Promise<any>, channels: string[] }}
 */
export async function loadOriginal(asarPath = DEFAULT_ASAR) {
  const asar = openAsar(asarPath);
  const pkg = JSON.parse(asar.read("package.json"));
  const mainRel = pkg.main ?? "index.js";
  const code = asar.read(mainRel);

  const fake = createFakeElectron();
  // __dirname/__filename 은 실제 Electron 처럼 asar 내부 경로로 둔다.
  const filename = path.join(asarPath, mainRel);
  const dirname = path.dirname(filename);
  const realRequire = createRequire(filename);
  const sandboxRequire = (id) => (id === "electron" ? fake.module : realRequire(id));
  const mod = { exports: {} };

  // 같은 realm 에서 실행해 반환 객체의 프로토타입이 테스트 쪽과 같도록 한다.
  const wrapped = vm.runInThisContext(Module.wrap(code), { filename });
  wrapped.call(mod.exports, mod.exports, sandboxRequire, mod, filename, dirname);

  // app.whenReady().then(...) 콜백까지 흘려보낸다.
  await new Promise((r) => setImmediate(r));

  async function invoke(channel, ...args) {
    const handler = fake.handlers.get(channel);
    if (!handler) throw new Error(`No handler registered for '${channel}'`);
    const event = { sender: { id: 1 }, senderFrame: { url: "file://" + path.join(dirname, "index.html") } };
    // 렌더러 → main 인자 직렬화, main → 렌더러 결과 직렬화를 흉내낸다.
    const clonedArgs = structuredClone(args);
    const result = await handler(event, ...clonedArgs);
    return structuredClone(result);
  }

  return { handlers: fake.handlers, windows: fake.windows, channels: [...fake.handlers.keys()], invoke };
}

// 직접 실행: node harness.mjs [asarPath] [text]
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const asarPath = process.argv[2] ?? DEFAULT_ASAR;
  const text = process.argv[3] ?? "#Hello world\n#hello 메모 #태그";
  const orig = await loadOriginal(asarPath);
  console.log("registered channels:", orig.channels);
  console.log("windows:", orig.windows.map((w) => w.loaded));
  console.log(JSON.stringify(await orig.invoke("memo:summarize", text), null, 2));
}
