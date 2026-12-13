// 영상 더빙·듣기의 큰 자료(1.39.0, extension/src/packs.js·local/get-worker.js): 받을 목록이 옳은지, 흘려 재는 SHA-256 이 맞는지,
// 웹스토어 규칙(코드는 모두 묶음 안, 밖에서 받는 것은 자료뿐)을 지키는지.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const { ROOT } = require('./lib/load');

const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const PACKS = vm.runInNewContext(read('extension/src/packs.js') + '\nJSON.stringify(LZK_PACKS)');
const packs = JSON.parse(PACKS);

test('받을 목록: 정해진 판(커밋)의 허깅페이스 주소, 크기와 sha256, 겹치는 파일 없음', () => {
  assert.deepEqual(Object.keys(packs).sort(), ['ear', 'voice']);
  for (const [id, p] of Object.entries(packs)) {
    const at = /^https:\/\/huggingface\.co\/[\w.-]+\/[\w.-]+\/resolve\/([0-9a-f]{40})\/([\w/]*\/)?$/.exec(p.base);
    assert.ok(at, id + ' ' + p.base);
    assert.ok(p.v && at[1].startsWith(p.v), id + ' 판 표시');
    assert.equal(new Set(p.files.map((f) => f[0])).size, p.files.length, id);
    for (const [rel, size, sha] of p.files) {
      assert.match(rel, /^\w[\w ./-]*$/, rel); // 주소에 그대로 붙인다(빈칸은 fetch 가 %20 으로)
      assert.ok(!rel.includes('..'), rel);
      assert.ok(Number.isInteger(size) && size > 0, rel);
      assert.match(sha, /^[0-9a-f]{64}$/, rel);
      // 웹스토어: 밖에서 받은 실행 코드를 쓰면 안 된다 — 자료만
      assert.doesNotMatch(rel, /\.(m?js|wasm|wgsl|html?|css|exe|dll)$/i, rel);
    }
  }
  // 창에 적은 크기(0.9 · 1.0 GB)가 맞는지
  const gb = (id) => (packs[id].files.reduce((s, f) => s + f[1], 0) / 1e9).toFixed(1);
  assert.equal(gb('voice'), '0.9');
  assert.equal(gb('ear'), '1.0');
});

test('흘려 재는 SHA-256: 조각을 어떻게 나눠 넣어도 node 의 값과 같다', () => {
  const ctx = vm.createContext({ Uint8Array, Uint32Array, DataView, Math, TextEncoder });
  vm.runInContext(read('extension/src/local/get-worker.js') + '\nthis.S = Sha256;', ctx);
  for (const n of [0, 1, 55, 56, 63, 64, 65, 127, 128, 1000, 4097, 70001]) {
    const b = crypto.randomBytes(n);
    const h = new ctx.S();
    for (let i = 0; i < n; ) {
      const k = Math.min(n - i, 1 + crypto.randomInt(200));
      h.update(new Uint8Array(b.subarray(i, i + k)));
      i += k;
    }
    assert.equal(h.hex(), crypto.createHash('sha256').update(b).digest('hex'), String(n));
  }
});

test('목소리·듣기 글에 쓰는 낱말이 스크립트와 확장 창에서 같은 자료 이름을 쓴다', () => {
  for (const f of ['th-korean.user.js', 'extension/src/popup.js']) {
    const m = /const LOCAL_SAY = \{([\s\S]*?)\n\s*\};/.exec(read(f));
    assert.ok(m, f);
    assert.deepEqual([...m[1].matchAll(/^\s*(\w+): \[/gm)].map((x) => x[1]).sort(), Object.keys(packs).sort(), f);
  }
});
