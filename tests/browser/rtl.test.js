// 2단계(1.39.2): 아랍어·히브리어·우르두어처럼 오른쪽에서 왼쪽으로 쓰는 글 — 옮긴 자막·말풍선 뜻의 끝 부호(! .)가 문장의
// 끝(왼쪽)에 놓이는지 진짜 크롬으로 잰다. 예전에는 왼쪽에서 오른쪽으로 쓰는 사이트 안이라 문장 앞(오른쪽)에 붙어 보였다.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { open } = require('./lib/session');
const { PAGES } = require('./lib/pages');

test('옮긴 글의 끝 부호 자리: 아랍어·히브리어는 왼쪽 끝, 영어·한국어는 오른쪽 끝', { timeout: 60000 }, async () => {
  const S = await open({ pages: PAGES, glossary: '' });
  try {
    await S.setMyLang('ar');
    const t = await S.chrome.tab();
    await t.go('https://shopee.sg/');
    await t.until(`document.getElementById('lzk-fab')`, 15000, '단추');
    const at = (cls, text) => t.ev(`(() => {
      const d = document.createElement('div');
      d.className = ${JSON.stringify(cls)};
      const s = d.appendChild(document.createElement('span'));
      s.textContent = ${JSON.stringify(text)};
      document.body.appendChild(d);
      const n = s.firstChild;
      const box = (a, b) => { const r = document.createRange(); r.setStart(n, a); r.setEnd(n, b); return r.getBoundingClientRect(); };
      const all = box(0, n.length), end = box(n.length - 1, n.length);
      d.remove();
      return (end.left + end.right) / 2 < (all.left + all.right) / 2 ? '왼쪽' : '오른쪽';
    })()`);
    for (const cls of ['lzk-dubsub', 'lzk-msgko']) {
      assert.equal(await at(cls, 'مرحبا يا صديقي!'), '왼쪽', cls);
      assert.equal(await at(cls, 'שלום חבר שלי.'), '왼쪽', cls);
      assert.equal(await at(cls, 'Hello my friend!'), '오른쪽', cls);
      assert.equal(await at(cls, '안녕하세요.'), '오른쪽', cls);
    }
    // 우리 설정 창은 사이트(영어)가 아니라 내 언어의 방향을 따른다
    await t.ev(`document.getElementById('lzk-fab').click(), 1`);
    await t.until(`document.getElementById('lzk-panel')`, 10000, '설정 창');
    assert.equal(await t.ev(`getComputedStyle(document.getElementById('lzk-panel')).direction`), 'rtl');
  } finally {
    await S.close();
  }
});
