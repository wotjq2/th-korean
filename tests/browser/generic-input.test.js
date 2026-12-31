// 보통 사이트 입력칸: 번역을 기다리는 사이에 사이트가 입력칸을 새 칸으로 바꿔 끼워도(위키백과 Vue 검색칸) 화면의 칸에
// 바꾼 말이 들어간다. 2026-11-23 일본어 위키백과에서 안내에는 일본어가 보였는데 칸은 한국어 그대로였다 — 떨어져 나간 옛 칸에만 썼다.
'use strict';
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { open } = require('./lib/session');
const { PAGES } = require('./lib/pages');

const T = { timeout: 60000 };

// 한국어라고 밝힌 검색 사이트 — ?r=1 이면 태국어 검색 결과가 많이 보인다.
const TH_ROW = 'ส้มโอ ผลไม้ไทย ราคาถูก ส่งฟรีทั่วประเทศ รีวิวจากลูกค้าจริง ';
const koSearch = (u) => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>검색</title></head><body>
<form onsubmit="return false"><input id="q" name="q" type="text"></form><p>검색 결과</p>${u.searchParams.get('r') ? `<div>${TH_ROW.repeat(8)}</div>` : ''}</body></html>`;
// 한국어 사이트인데 lang="en" 이고 영어 파일 이름·코드가 많다(2026-12-31 사용자의 자료 사이트: 한글 449·로마자 1,034, 코드 1,344).
// ?en=1 이면 진짜 영어 사이트.
const wrongLang = (u) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>자료 검색</title></head><body>
<form onsubmit="return false"><input id="q" name="q" type="text"></form>
${u.searchParams.get('en') ? '<p>The latest news and stories for you, from all over the world. '.repeat(20) : `<p>${'영화 드라마 음악 만화 게임 도서 교육 최신 인기 검색 순위 '.repeat(20)}</p><p>${'VA - Best Ballads (2020) 1080p '.repeat(70)}</p>`}
<script>/* ${'function advertisement(banner) { return banner; } '.repeat(35)} */</script></body></html>`;
// 뒤로 가기 캐시(bfcache)에 들어가는 페이지 — no-store 를 붙이지 않는다.
const backSite = (u) => (res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"></head><body><p>Hello, page ${u.pathname}</p>
<form onsubmit="return false"><input id="q" type="text"></form><a id="next" href="/two">next</a>
<script>window.born = Math.random();</script></body></html>`);
};

describe('보통 사이트 입력칸', () => {
  let S;
  let t;
  before(async () => {
    S = await open({ pages: { ...PAGES, 'search.example.com': koSearch, 'back.example.com': backSite, 'wrong.example.com': wrongLang }, glossary: '' });
    await S.setMyLang('ko');
    t = await S.chrome.tab();
  });
  after(async () => S && S.close());

  test('번역을 기다리는 사이에 칸이 바뀌어도 화면의 칸에 태국어', T, async () => {
    S.fake.opts.mtDelay = 1200; // 칸은 0.3초 뒤에 바뀐다 — 번역 답은 그 뒤에
    try {
      await t.go('https://swap.example.com/');
      await t.until(`document.getElementById('lzk-fab')`, 10000, "'한' 단추");
      await t.typeIn('#q', '파란 우산 세 개');
      await t.enter();
      const v = await t.until(`(() => { const i = document.querySelector('input[name=q]'); return window.__swapped && i.className === 'swapped' && i.value.includes('[th]') && i.value; })()`, 15000, '바뀐 칸에 태국어');
      // '세 개' 는 용어집 짜맞추기로 '3 ชิ้น', 나머지는 (늦게 오는) 구글 답
      assert.match(v, /\[th\]/);
      assert.doesNotMatch(v, /[가-힣]/);
      // 다시 Enter 하면 그대로 사이트 검색(바꾼 말은 내 언어가 아니다)
      assert.equal(await t.ev(`document.activeElement === document.querySelector('input[name=q]')`), true, '새 칸에 포커스');
    } finally {
      S.fake.opts.mtDelay = 0;
    }
  });

  // 2026-12-12 사용자: '번역' 에서 고른 언어를 풀어도 그 언어로 계속 바뀌고, 크롬을 다시 켜야 풀렸다.
  const pick = (id) =>
    t.ev(`(() => { const b = document.querySelector('#lzk-langbar'); b.querySelector('.lzk-lang-toggle').click(); b.querySelector('[data-lang="${id}"]').click(); return b.querySelector('.lzk-lang-toggle').textContent; })()`);
  const typeEnter = async (text) => {
    await t.ev(`(() => { const i = document.getElementById('q'); i.value = ''; i.focus(); return 1; })()`);
    await t.typeIn('#q', text);
    await t.enter();
    await new Promise((r) => setTimeout(r, 1200));
    return t.ev(`document.getElementById('q').value`);
  };

  test('한국어 사이트: 태국어 검색 결과가 보여도 풀면 한국어 그대로', T, async () => {
    await S.setStore({ 'gm:confirmSearch': true, 'gm:typeLang': '' });
    await t.go('https://search.example.com/');
    await t.until(`document.querySelector('#lzk-langbar')`, 10000, '언어 막대');
    assert.match(await pick('th'), /태/);
    assert.match(await typeEnter('자몽'), /\[th\]/);
    await t.go('https://search.example.com/?r=1'); // 태국어 결과 화면 — 예전에는 '태국어 페이지' 로 알았다
    await t.until(`document.querySelector('#lzk-langbar')`, 10000, '언어 막대');
    await new Promise((r) => setTimeout(r, 1500));
    assert.doesNotMatch(await pick('th'), /태/);
    assert.equal(await typeEnter('포도'), '포도');
  });

  // 2026-12-31 사용자: 언어를 고르지 않았고 한국어 사이트인데 왜 '→ EN' 이 나오나.
  test('lang="en" 이라고 잘못 밝힌 한국어 사이트: 고르지 않으면 단추도 없고 한국어 그대로', T, async () => {
    await S.setStore({ 'gm:confirmSearch': true, 'gm:typeLang': '' });
    const chip = `(() => { const c = document.getElementById('lzk-thchip'); return c && c.style.display !== 'none' ? c.textContent : ''; })()`;
    await t.go('https://wrong.example.com/');
    await t.until(`document.querySelector('#lzk-langbar')`, 10000, '언어 막대');
    await new Promise((r) => setTimeout(r, 3000)); // 2.5초마다 다시 보는 것까지
    await t.typeIn('#q', '발라드');
    assert.equal(await t.ev(chip), '');
    await t.enter();
    await new Promise((r) => setTimeout(r, 1200));
    assert.equal(await t.ev(`document.getElementById('q').value`), '발라드');
    // 진짜 영어 사이트에서는 예전처럼
    await t.go('https://wrong.example.com/?en=1');
    await t.until(`document.querySelector('#lzk-langbar')`, 10000, '언어 막대');
    await new Promise((r) => setTimeout(r, 1000));
    await t.typeIn('#q', '발라드');
    assert.match(await t.ev(chip), /EN/);
  });

  test('뒤로 가기로 돌아온 페이지도 푼 언어를 따른다', T, async () => {
    await S.setStore({ 'gm:typeLang': '' });
    await t.go('https://back.example.com/one');
    await t.until(`document.querySelector('#lzk-langbar')`, 10000, '언어 막대');
    const born = await t.ev('window.born');
    await pick('th');
    assert.match(await typeEnter('자몽'), /\[th\]/);
    await t.ev(`document.getElementById('next').click(), 1`);
    await t.until(`location.pathname === '/two' && document.querySelector('#lzk-langbar .lzk-lang-toggle')?.textContent.includes('태')`, 10000, '2쪽');
    assert.doesNotMatch(await pick('th'), /태/);
    await t.ev('history.back(), 1');
    await t.until(`location.pathname === '/one' && !!document.querySelector('#lzk-langbar')`, 10000, '1쪽으로 돌아옴');
    const cached = (await t.ev('window.born')) === born; // 뒤로 가기 캐시에서 되살아났는가(크롬이 정한다)
    assert.equal(await typeEnter('딸기'), '딸기', cached ? '캐시에서 되살아난 1쪽' : '새로 읽은 1쪽');
    assert.doesNotMatch(await t.ev(`document.querySelector('#lzk-langbar .lzk-lang-toggle').textContent`), /태/);
  });

  test('확장 오류 없음', async () => {
    assert.deepEqual(t.errors(), []);
  });
});
