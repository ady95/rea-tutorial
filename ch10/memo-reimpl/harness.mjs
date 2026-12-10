// 원본 main 프로세스 코드를 가짜 electron 모듈로 로드해,
// ipcMain.handle 로 등록된 처리기를 꺼내 호출하는 하네스.
//
// - app.asar 를 읽기 전용으로 파싱해 main.js 를 메모리에서 꺼낸다(디스크에 풀지 않음).
// - Module._load 를 가로채 require("electron") 요청에만 가짜 모듈을 돌려준다.
// - app.whenReady() 는 끝나지 않는 Promise 를 돌려줘 창 생성 코드가 실행되지 않게 한다.

import fs from 'node:fs';
import path from 'node:path';
import Module from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_ASAR = path.resolve(here, '..', 'memo-bin', 'app.asar');

/** ASAR 에서 파일 하나를 Buffer 로 읽는다. */
export function readAsarFile(asarPath, innerPath) {
  const buf = fs.readFileSync(asarPath);
  const headerPickleSize = buf.readUInt32LE(4);
  const jsonLength = buf.readUInt32LE(12);
  const header = JSON.parse(buf.subarray(16, 16 + jsonLength).toString('utf8'));
  const dataStart = 8 + headerPickleSize;

  let node = header;
  for (const part of innerPath.split('/')) {
    node = node.files?.[part];
    if (!node) throw new Error(`ASAR 안에 ${innerPath} 가 없습니다`);
  }
  if (node.unpacked) throw new Error(`${innerPath} 는 unpacked 항목입니다`);
  const offset = dataStart + Number(node.offset);
  return buf.subarray(offset, offset + node.size);
}

/** 가짜 electron 모듈. 호출 기록과 등록된 처리기를 노출한다. */
export function createFakeElectron() {
  const handlers = new Map();
  const calls = [];

  class BrowserWindow {
    constructor(options) {
      calls.push(['BrowserWindow', options]);
    }
    loadFile(file) {
      calls.push(['loadFile', file]);
      return Promise.resolve();
    }
  }

  const fake = {
    app: {
      whenReady() {
        calls.push(['app.whenReady']);
        return new Promise(() => {}); // 영원히 대기 → 창을 만들지 않음
      },
      on() {},
      quit() {},
    },
    BrowserWindow,
    ipcMain: {
      handle(channel, listener) {
        if (handlers.has(channel)) {
          throw new Error(`Attempted to register a second handler for '${channel}'`);
        }
        handlers.set(channel, listener);
      },
      removeHandler(channel) {
        handlers.delete(channel);
      },
      on() {},
    },
    contextBridge: { exposeInMainWorld() {} },
    ipcRenderer: {},
  };
  return { fake, handlers, calls };
}

/**
 * 원본 main.js 를 가짜 electron 으로 실행하고 처리기를 꺼낸다.
 * 반환: { handlers, calls, invoke(channel, ...args) }
 * invoke 는 Electron ipcMain.handle 의미론을 흉내 낸다:
 * 인자와 결과를 structuredClone 하고, 결과를 Promise 로 돌려준다.
 */
export function loadOriginalMain({ asarPath = DEFAULT_ASAR, entry = 'main.js' } = {}) {
  const code = readAsarFile(asarPath, entry).toString('utf8');
  const { fake, handlers, calls } = createFakeElectron();

  // 원본이 기대하는 __dirname/__filename 은 asar 내부 가상 경로
  const filename = path.join(asarPath, entry);
  const mod = new Module(filename, null);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(path.dirname(asarPath));

  const originalLoad = Module._load;
  Module._load = function patchedLoad(request, parent, isMain) {
    if (request === 'electron') return fake;
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    mod._compile(code, filename);
  } finally {
    Module._load = originalLoad; // 다른 코드에 영향이 없도록 즉시 복원
  }

  const fakeEvent = Object.freeze({ sender: { id: 1 }, senderFrame: null, processId: 0, frameId: 0 });

  async function invoke(channel, ...args) {
    const handler = handlers.get(channel);
    if (!handler) throw new Error(`No handler registered for '${channel}'`);
    const clonedArgs = args.map((a) => structuredClone(a));
    const result = await handler(fakeEvent, ...clonedArgs);
    return structuredClone(result);
  }

  return { handlers, calls, invoke };
}

// 직접 실행 시 간단 데모: node harness.mjs "메모 #Tag"
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { handlers, invoke } = loadOriginalMain();
  console.log('registered channels:', [...handlers.keys()]);
  console.log(await invoke('memo:summarize', process.argv[2] ?? 'hello #World\r\n#world #메모'));
}
