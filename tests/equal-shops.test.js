// 30개 언어 평등 — 쇼핑몰(2026-12-24): 주소로 들어온 내 말 검색어를 다시 찾아 주는 것, 자주 나오는 말을 정해 둔 값으로 보이는 것.
// 둘 다 한국어 사용자에게만 되던 것이다.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { load } = require('./lib/load');
const base = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config.json'), 'utf8'));
const LANGS = ['ko', ...base.languages.map((l) => l.id)];
const myOf = (id) => (id === 'zh' ? 'zh-CN' : id);
// '무선 이어폰' — 자기 글자로 쓰는 언어
const WORD = {
  ko: '무선 이어폰', ja: 'ワイヤレスイヤホン', zh: '无线耳机', 'zh-TW': '無線耳機', yue: '無線耳機', th: 'หูฟังไร้สาย', lo: 'ຫູຟັງໄຮ້ສາຍ', km: 'កាសឥតខ្សែ', my: 'ကြိုးမဲ့နားကြပ်',
  hi: 'वायरलेस ईयरफ़ोन', mr: 'वायरलेस इअरफोन', bn: 'ওয়্যারলেস ইয়ারফোন', ta: 'வயர்லெஸ் இயர்போன்', te: 'వైర్‌లెస్ ఇయర్‌ఫోన్', ur: 'وائرلیس ایئر فون', ar: 'سماعات لاسلكية', he: 'אוזניות אלחוטיות', ru: 'беспроводные наушники', mn: 'утасгүй чихэвч',
};
const LATIN = LANGS.filter((l) => !WORD[l]);

// 주소에 q 를 넣고 쇼핑몰을 연다 → 옮겨 간 주소(없으면 '')
async function visit(my, host, param, q, out) {
  const http = (u) => (/translate\.googleapis\.com/.test(u) ? (u.includes('translate_a/t') ? JSON.stringify([out]) : JSON.stringify([[[out, q]]])) : undefined);
  const s = load({ host, myLang: myOf(my), config: { ...base, receive: {} }, http });
  let to = '';
  s.sandbox.location.search = `?${param}=${encodeURIComponent(q)}`;
  s.sandbox.location.replace = (u) => (to = u);
  const real = s.sandbox.setTimeout;
  s.sandbox.setTimeout = (fn, ms, ...a) => (ms === 700 || ms === 900 ? (fn(), 0) : real(fn, ms, ...a));
  await s.peek('rescueKoreanQuery')();
  return [to && new URLSearchParams(to.split('?')[1]).get(param), s.toasts];
}

test('자기 글자가 있는 언어 19개 · 로마자 언어 12개로 나뉜다', () => {
  assert.equal(Object.keys(WORD).length, 19);
  assert.equal(LATIN.length, 12);
});

test('주소의 검색어: 내 글자로 쓴 말이면 쇼핑몰 말로 바꿔 다시 찾는다 — 어느 언어든', async () => {
  for (const [my, q] of Object.entries(WORD)) {
    const [vn] = await visit(my, 'shopee.vn', 'keyword', q, 'tai nghe không dây');
    assert.equal(vn, 'tai nghe không dây', `${my} → 베트남`);
    const [th, toasts] = await visit(my, 'www.lazada.co.th', 'q', q, 'หูฟังไร้สาย');
    assert.equal(th, my === 'th' ? '' : 'หูฟังไร้สาย', `${my} → 태국`); // 태국 사람이 태국 쇼핑몰에서 쓴 말은 그대로
    if (my !== 'th') assert.ok(toasts.length, my);
  }
});

test('주소의 검색어: 이미 쇼핑몰 말이거나 남의 말이면 그대로', async () => {
  for (const my of LANGS) {
    assert.equal((await visit(my, 'shopee.vn', 'keyword', 'tai nghe', 'x'))[0], '', my);
    assert.equal((await visit(my, 'www.lazada.co.th', 'q', 'iPhone 17', 'x'))[0], '', my);
    if (my !== 'ko') assert.equal((await visit(my, 'www.lazada.co.th', 'q', 'หูฟัง', 'x'))[0], '', my);
  }
  for (const my of ['zh', 'zh-TW', 'yue', 'ja']) assert.equal((await visit(my, 'shopee.tw', 'keyword', '無線耳機', 'x'))[0], '', `${my} 대만 쇼핑몰의 한자`);
  assert.equal((await visit('ja', 'shopee.tw', 'keyword', 'ワイヤレスイヤホン', '無線耳機'))[0], '無線耳機'); // 가나는 일본어다
});

test('자주 나오는 말: 상표는 그대로, 나머지는 화면 글 표의 말로 — 어느 언어든', async () => {
  const dir = path.join(__dirname, '..', '.dev-tools', 'data', 'lazada', 'th-korean-glossary');
  for (const my of LANGS) {
    const f = `ui-${myOf(my)}.txt`;
    const real = my !== 'ko' && fs.existsSync(path.join(dir, f)) ? fs.readFileSync(path.join(dir, f), 'utf8') : '';
    const files = my === 'ko' ? {} : { [f]: real.includes('\n플래시 세일=') ? real : '플래시 세일=SALE\n무료배송=FREE\n바우처=V\n더 보기=MORE\n접기=LESS\n' };
    const s = load({ host: 'www.lazada.co.th', myLang: myOf(my), config: { ...base, receive: {} }, glossaryFiles: files });
    s.peek('pageSeeds')();
    await new Promise((r) => setTimeout(r, 15));
    const p = s.peek('pageSeeds')();
    assert.equal(Object.keys(p).length, 10, my);
    for (const k of ['LazMall', 'Lazada', 'LazLive']) assert.equal(p[k], k, my);
    for (const [k, v] of Object.entries(p)) assert.ok(v && (my === 'ko' || !/[가-힣]/.test(v)), `${my} ${k}=${v}`);
    const out = await s.peek('translateToKorean')(['LazMall', 'ย่อรายละเอียด']);
    assert.equal(out[0], 'LazMall', my);
    assert.equal(out[1], p['ย่อรายละเอียด'], my);
  }
});
