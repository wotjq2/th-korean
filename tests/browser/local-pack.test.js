// 영상 더빙·듣기의 큰 자료 받기(1.39.0): 확장 창의 [내려받기] → 확장 저장소(OPFS)에 받아 sha256 을 맞춰 보고, 끊기면 그 자리부터
// 잇고, 멈췄다 이어 받고, 잘못 온 파일은 버리고, [지우기] 로 지운다. 가짜 허깅페이스(fake-net)와 작은 자료(packs.js 를 바꿔 끼움)로.
'use strict';
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { open } = require('./lib/session');
const { sleep } = require('./lib/chrome');

const T = { timeout: 90000 };
const big = crypto.randomBytes(5e6);
const small = Buffer.from('{"a":1}');
const FILES = { '/w/sub/a.json': small, '/w/big.bin': big };
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const files = Object.entries(FILES).map(([p, b]) => [p.slice(3), b.length, sha(b)]);
const TOTAL = big.length + small.length;

let mode = ''; // '' 정상 · 'cut' 2MB 뒤 끊기(한 번) · 'hang' 2MB 뒤 멈춤 · 'bad' 다른 내용 · 'down' 503
const asked = []; // [경로, 시작 자리]
function hf(u, req) {
  return (res) => {
    const b = FILES[u.pathname];
    const at = +((/bytes=(\d+)-/.exec(req.headers.range || '') || [])[1] || 0);
    asked.push([u.pathname, at]);
    if (!b || mode === 'down') return res.writeHead(b ? 503 : 404, { 'Access-Control-Allow-Origin': '*' }).end();
    const isBig = b === big;
    res.writeHead(at ? 206 : 200, { 'Access-Control-Allow-Origin': '*', 'Content-Length': b.length - at });
    const out = mode === 'bad' && isBig ? Buffer.alloc(b.length - at, 7) : b.subarray(at);
    if (!isBig || (mode !== 'cut' && mode !== 'hang')) return res.end(out);
    res.write(out.subarray(0, 2e6), () => {
      if (mode === 'cut') setTimeout(() => ((mode = ''), res.destroy()), 300);
    });
  };
}

describe('영상 더빙·듣기 자료 받기', () => {
  let S;
  before(async () => {
    S = await open({
      pages: { 'huggingface.co': hf, 'www.example.com': () => '<!doctype html><html lang="en"><body><p>Hello there, this is a test page.</p><input type="text"></body></html>' },
      glossary: '',
      patch(ext) {
        const f = path.join(ext, 'packs.js');
        const src = fs.readFileSync(f, 'utf8');
        const pack = JSON.stringify({ v: 'test1', base: 'https://huggingface.co/w/', files });
        const at = src.indexOf('const LZK_PACKS = {');
        const end = src.indexOf('\n};', at) + 3;
        fs.writeFileSync(f, src.slice(0, at) + `const LZK_PACKS = { voice: ${pack}, ear: ${pack} };` + src.slice(end));
      },
    });
  }, T);
  after(async () => S && S.close());

  const ask = (c, p = 'ear') => S.popup.ev(`chrome.runtime.sendMessage({ t: 'local', c: '${c}', p: '${p}' })`);
  const wait = async (ok, ms = 25000, p = 'ear') => {
    for (const end = Date.now() + ms; ; await sleep(300)) {
      const i = (await ask('info', p))[p];
      if (ok(i)) return i;
      if (Date.now() > end) throw new Error('기다리다 끝남: ' + JSON.stringify(i));
    }
  };
  const row = () => S.popup.ev(`(() => { const e = document.querySelector('#litems [data-p=ear]'); return e ? e.innerText.replace(/\\s+/g, ' ') : ''; })()`);

  test('누르기 전에는 아무것도 받지 않는다 — 확장 창에 크기와 단추만', T, async () => {
    const i = (await ask('info')).ear;
    assert.deepEqual([i.have, i.ready, !!i.getting], [0, false, false]);
    assert.equal(asked.length, 0);
    await S.popup.until(`/내려받기 \\(/.test(document.querySelector('#litems [data-p=ear]')?.innerText || '')`, 8000);
  });

  test('단추를 누르면 받고, 도중에 끊기면 그 자리부터 이어 받는다', T, async () => {
    mode = 'cut';
    await S.popup.ev(`document.querySelector('#litems [data-p=ear] button').click()`);
    const i = await wait((x) => x.ready);
    assert.equal(i.have, TOTAL);
    const bigs = asked.filter((a) => a[0] === '/w/big.bin');
    assert.equal(bigs.length, 2, JSON.stringify(asked));
    assert.equal(bigs[0][1], 0);
    assert.ok(bigs[1][1] > 0 && bigs[1][1] <= 2e6, String(bigs[1][1]));
    // 받은 것이 정말 같은지 — 확장 저장소에서 다시 읽는다
    const got = await S.popup.ev(`(async () => { let d = await navigator.storage.getDirectory(); for (const x of ['packs', 'ear']) d = await d.getDirectoryHandle(x); const f = await (await d.getFileHandle('big.bin')).getFile(); const h = await crypto.subtle.digest('SHA-256', await f.arrayBuffer()); return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join(''); })()`);
    assert.equal(got, sha(big));
    await S.popup.until(`/준비 끝/.test(document.querySelector('#litems [data-p=ear]').innerText)`, 8000);
    assert.equal((await ask('info')).voice.ready, false); // 다른 자료는 그대로
  });

  test('지우기: 자리가 비고 다시 [내려받기] 가 나온다', T, async () => {
    const i = (await ask('del')).ear;
    assert.deepEqual([i.have, i.ready], [0, false]);
    await S.popup.reload();
    await S.popup.until(`/내려받기 \\(/.test(document.querySelector('#litems [data-p=ear]')?.innerText || '')`, 8000);
  });

  test('멈추기: 받은 만큼 남고, 이어받기로 나머지만 받는다', T, async () => {
    mode = 'hang';
    asked.length = 0;
    await ask('get');
    await wait((x) => x.getting && x.have > 1e6);
    const s = (await ask('stop')).ear;
    assert.ok(!s.getting && !s.ready && s.have > 1e6, JSON.stringify(s));
    await S.popup.reload();
    await S.popup.until(`/이어받기 \\(\\d+%\\)/.test(document.querySelector('#litems [data-p=ear]')?.innerText || '')`, 8000);
    mode = '';
    await ask('get');
    await wait((x) => x.ready);
    const last = asked.filter((a) => a[0] === '/w/big.bin').pop();
    assert.ok(last[1] > 1e6, JSON.stringify(asked)); // 처음부터가 아니라 이어서
  });

  test('내용이 다른 파일은 쓰지 않고 알린다', T, async () => {
    await ask('del');
    mode = 'bad';
    await ask('get');
    const i = await wait((x) => x.fail);
    assert.equal(i.fail, 'bad');
    assert.equal(i.ready, false);
    await S.popup.reload();
    await S.popup.until(`/파일이 잘못 왔습니다/.test(document.querySelector('#litems [data-p=ear]')?.innerText || '')`, 8000, await row());
    mode = '';
  });

  // 2026-12-12 사용자: 재생 막대의 작은 「한」 을 못 찾았다 — 오른쪽 아래 「한」 설정 창에서도 더빙을 켜고 자료를 받는다
  test("오른쪽 아래 「한」 설정 창에도 '영상 자막·더빙' — 켜면 영상 창과 같은 설정이 바뀐다", T, async () => {
    const t = await S.chrome.tab();
    await t.go('https://www.example.com/');
    await t.until(`document.getElementById('lzk-fab')`, 10000, "'한' 단추");
    await t.click('#lzk-fab');
    await t.until(`document.querySelector('#lzk-panel #lzk-dub-voice')`, 10000, '더빙 칸');
    const dub = () => S.getStore('gm:videoDub');
    const before = !!((await dub()) || {}).voiceOn;
    assert.equal(await t.ev(`document.getElementById('lzk-dub-voice').checked`), before);
    await t.ev(`document.getElementById('lzk-dub-voice').click(), 1`);
    for (let i = 0; i < 20 && !!((await dub()) || {}).voiceOn === before; i++) await sleep(150);
    assert.equal(!!(await dub()).voiceOn, !before);
    // 받는 줄은 그 자료를 쓸 수 있는 컴퓨터에서만 — 듣기(유튜브 전용)는 다른 사이트에서는 보이지 않는다
    assert.equal(await t.ev(`!!document.querySelector('#lzk-dubset .lzk-dub-local [data-p=ear]')`), false);
  });

  test('느리다고 쉬게 한 것은 [다시 해 보기] 로 되살린다', T, async () => {
    await ask('get');
    await wait((x) => x.ready);
    await ask('bad'); // 까닭을 모르면 쉬지 않는다
    assert.equal((await ask('info')).ear.bad, '');
    await S.popup.ev(`chrome.runtime.sendMessage({ t: 'local', c: 'bad', p: 'ear', why: 'slow' })`);
    assert.equal((await ask('info')).ear.bad, 'slow');
    const up = await ask('up');
    assert.equal(up.ok, false);
    assert.equal((await ask('again')).ear.bad, '');
    assert.equal((await ask('up')).ok, true);
  });
});
