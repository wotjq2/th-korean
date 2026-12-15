// 번역 도우미: 영상 자막용 글자 읽기(Tesseract)를 크롬에 맞춰 켜고 끈다(2026-12-15 사용자: 크롬이 켜져 있는 동안은 시간으로 끄지
// 말고, 크롬이 꺼지면 끈다). 엔진과 ocr-worker 를 임시 폴더에 복사해 진짜로 띄우고, tesseract.js 는 켜고 끈 것을 적는 가짜로,
// 크롬은 그 확장이 열어 두는 named pipe 로 대신한다(진짜 것은 ChromeLink.cs MtBridge).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const { spawn } = require('child_process');
const { ROOT } = require('./lib/load');

const skip = process.platform === 'win32' ? false : 'named pipe 는 윈도우 시험';
const T = { skip, timeout: 60000 };
const DAY = 24 * 60 * 60 * 1000;
const GRACE = 1200;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 크롬 켜기·끄기
function fakeChrome() {
  const name = `th-korean-mt-test-${process.pid}-${Math.random().toString(36).slice(2)}`;
  let server = null;
  const socks = new Set();
  return {
    name,
    open: () =>
      new Promise((resolve) => {
        server = net.createServer((s) => {
          socks.add(s);
          s.on('error', () => {});
          s.on('close', () => socks.delete(s));
          s.resume();
        });
        server.listen(`\\\\.\\pipe\\${name}`, resolve);
      }),
    close: () =>
      new Promise((resolve) => {
        for (const s of socks) s.destroy();
        if (!server) return resolve();
        server.close(resolve);
        server = null;
      }),
  };
}

function start(chrome, { store = {}, mem = 32e9 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'engine-chrome-'));
  const engine = process.env.TEST_ENGINE_DIR ? path.resolve(process.env.TEST_ENGINE_DIR) : path.join(ROOT, 'line-helper'); // 망가뜨린 사본
  for (const f of ['engine.js', 'ocr-worker.js']) fs.copyFileSync(path.join(engine, f), path.join(dir, f));
  const log = path.join(dir, 'tess.log');
  fs.writeFileSync(log, '');
  fs.mkdirSync(path.join(dir, 'node_modules/tesseract.js'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'node_modules/tesseract.js/index.js'), `const fs = require('fs');
    const note = (s) => fs.appendFileSync(${JSON.stringify(log)}, s + '\\n');
    exports.createWorker = async (langs) => { const n = langs.join('+'); note('+' + n); return {
      setParameters: async () => {},
      recognize: async () => ({ data: { text: '我们得赶快离开这里', confidence: 95, lines: [], blocks: [{ paragraphs: [{ lines: [{ words:
        [...'我们得赶快离开这里'].map((t, i) => ({ text: t, confidence: 95, bbox: { x0: i * 40, x1: i * 40 + 38, y0: 0, y1: 40 } })) }] }] }] } }),
      terminate: async () => note('-' + n) }; };`);
  fs.mkdirSync(path.join(dir, 'data'));
  fs.writeFileSync(path.join(dir, 'data/store.json'), JSON.stringify(store));
  const p = spawn(process.execPath, ['-r', path.join(__dirname, 'lib/engine-net.js'), path.join(dir, 'engine.js')], {
    env: { ...process.env, TH_KOREAN_SRC: path.join(ROOT, 'th-korean.user.js'), TH_MT_PIPE: chrome.name, TH_CHROME_POLL_MS: '100', TH_CHROME_GRACE_MS: String(GRACE), TH_TOTAL_MEM: String(mem) },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let err = '';
  p.stderr.setEncoding('utf8');
  p.stderr.on('data', (d) => (err += d));
  let out = '';
  const wait = new Map();
  p.stdout.setEncoding('utf8');
  p.stdout.on('data', (d) => {
    out += d;
    for (let i; (i = out.indexOf('\n')) >= 0; out = out.slice(i + 1)) {
      const r = JSON.parse(out.slice(0, i));
      if (wait.has(r.id)) wait.get(r.id)(r);
    }
  });
  let next = 0;
  const call = (op, text) =>
    new Promise((resolve) => {
      wait.set(++next, resolve);
      p.stdin.write(JSON.stringify({ id: next, op, lang: '', text }) + '\n');
    });
  const events = () => fs.readFileSync(log, 'utf8').trim().split('\n').filter(Boolean);
  const until = async (f, what, ms = 10000) => {
    for (let t = 0; t < ms; t += 50) {
      if (f()) return;
      await sleep(50);
    }
    assert.fail(`${what} — ${events().join(' ')} / ${err.slice(-600)}`);
  };
  const stop = () =>
    new Promise((resolve) => {
      p.once('exit', () => {
        const saved = JSON.parse(fs.readFileSync(path.join(dir, 'data/store.json'), 'utf8'));
        fs.rmSync(dir, { recursive: true, force: true });
        resolve(saved);
      });
      p.stdin.end();
      setTimeout(() => p.kill(), 3000).unref();
    });
  return { call, events, until, stop, stderr: () => err };
}

// 영상에서 잘라 온 자막 줄 그림(흰 막대 무늬) — 가짜 인식기는 무엇이든 같은 글로 읽는다
function strip(langs) {
  const w = 400, h = 60;
  const px = Buffer.alloc(w * h * 4, 20);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (y >= 14 && y < 46 && x >= 20 && x < 380 && x % 40 < 30 && x % 8 < 4) px[i] = px[i + 1] = px[i + 2] = 245;
    px[i + 3] = 255;
  }
  return JSON.stringify({ w, h, vh: 720, rows: [12, 48], core: [12, 48], n: 1, langs, px: px.toString('base64') });
}

test('크롬이 켜지면 요즘 자막을 읽은 언어를 바로 켜고, 켜져 있는 동안 두고, 꺼지면 닫는다', T, async () => {
  const c = fakeChrome();
  const e = start(c, { store: { hsSeen: { 'zh-CN': Date.now() - 2 * DAY, th: Date.now() - 30 * DAY } } });
  try {
    await sleep(700);
    assert.deepEqual(e.events(), [], '크롬이 꺼져 있으면 아무것도 켜지 않는다');
    await c.open();
    await e.until(() => /글자 읽기 준비/.test(e.stderr()), '크롬이 켜지면 준비');
    const on = e.events();
    assert.ok(on.includes('+chi_sim'), on.join(' '));
    assert.ok(!on.includes('+tha'), `한 달 전에 본 언어는 켜지 않는다 ${on.join(' ')}`);
    // 크롬을 껐다 바로 다시 켬(업데이트) — 그대로 쓴다
    await c.close();
    await sleep(GRACE / 3);
    await c.open();
    await sleep(GRACE * 2);
    assert.deepEqual(e.events(), on, '껐다 바로 켜면 닫지도 다시 켜지도 않는다');
    await c.close();
    const opened = on.filter((x) => x[0] === '+').length;
    await e.until(() => e.events().filter((x) => x[0] === '-').length === opened, '크롬이 꺼지면 닫는다');
    // 다시 켜면 다시 준비
    await c.open();
    await e.until(() => e.events().filter((x) => x === '+chi_sim').length === 2, '다시 켜면 다시 준비');
  } finally {
    await c.close();
    await e.stop();
  }
});

test('박힌 자막을 본 적 없거나 메모리가 작은 PC 에서는 크롬이 켜져도 켜지 않는다', T, async () => {
  for (const opt of [{}, { mem: 8e9, store: { hsSeen: { 'zh-CN': Date.now() } } }]) {
    const c = fakeChrome();
    await c.open();
    const e = start(c, opt);
    try {
      await sleep(1500);
      assert.deepEqual(e.events(), [], JSON.stringify(opt));
      // 영상을 틀면 켜지고, 크롬이 꺼지면 닫는다
      const r = await e.call('hardsub', strip(['zh-CN', 'en']));
      assert.ok(r.ok, r.err);
      assert.ok(e.events().includes('+chi_sim'));
      await c.close();
      await e.until(() => e.events().includes('-chi_sim'), '크롬이 꺼지면 닫는다');
    } finally {
      await c.close();
      await e.stop();
    }
  }
});

test('언어가 정해진 자막(한 언어로만 물은 것)을 잘 읽으면 그 언어를 기억한다', T, async () => {
  const c = fakeChrome();
  const e = start(c);
  let saved;
  try {
    await e.call('hardsub', strip(['zh-CN', 'en', 'th']));
    await e.call('hardsub', strip(['zh-TW']));
  } finally {
    saved = await e.stop();
  }
  assert.deepEqual(Object.keys(saved.hsSeen || {}), ['zh-TW'], '여러 언어로 읽어 보는 중인 것은 기억하지 않는다');
});

test('말풍선·화면 번역용 글자 읽기는 크롬이 꺼져도 닫지 않는다', T, async () => {
  const c = fakeChrome();
  await c.open();
  const e = start(c);
  try {
    await e.call('ocr', 'bubble.png');
    await e.call('hardsub', strip(['zh-CN']));
    await sleep(300);
    await c.close();
    await e.until(() => e.events().includes('-chi_sim'), '자막용은 닫는다');
    assert.ok(!e.events().includes('-tha+kor+eng'), e.events().join(' '));
  } finally {
    await c.close();
    await e.stop();
  }
});
