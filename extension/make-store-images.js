// 웹스토어 그림을 언어마다 만든다 — 화면 사진 5장(1280×800)과 홍보 타일 2장(440×280, 1400×560).
//   1 시작하기 · 2 영상 자막(처음 2초 안내) · 3 메신저 · 4 외국 사이트 검색·쇼핑 · 5 윈도우 프로그램 — 장마다 사용 방법 3단계.
// 글은 store-texts/<언어>.txt(줄 순서 = 아래 KEYS), 단추 이름('내 언어'·'번역 도우미 받기'·'번역 도우미')은 실제 화면 글 표
// (용어집 저장소 ui-<언어>.txt)에서, 확장 이름은 locales.json 에서 가져온다 — 사진과 실제 화면의 말이 같게.
// 웹스토어는 사진을 640×400 으로 줄여 보여 준다(2026-12-16 안내문) — 글자는 크게, 글은 짧게.
// 돌리기: node extension/make-store-images.js [--out <폴더>] [--ui <용어집 저장소 폴더>] [언어 …]
//   → extension/store/올릴것/<번호-언어>/1.png … 5.png (공통 = 영어 글 + 31개 언어가 보이는 첫 장)
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const { pathToFileURL } = require('url');
const { launch, sleep } = require('../tests/browser/lib/chrome.js');

const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv.splice(i, 2)[1]; };
const STORE = path.join(__dirname, 'store');
const OUT = path.resolve(arg('--out', path.join(STORE, '올릴것')));
const UI = path.resolve(arg('--ui', path.join(__dirname, '../.dev-tools/data/lazada/th-korean-glossary')));
const only = process.argv.slice(2).filter((x) => x !== '--text');
const ICON = pathToFileURL(path.join(STORE, 'icon512.png')).href;
const NAMES = require('./locales.json');

const KEYS = ('free p1t p1s1 p1s2 p1s3 p1n lv lc ls lp p2t p2s1 p2s2 p2s3 p2n p2a p2b v p3t p3s1 p3s2 p3s3 p3n c1 c2 c3 ' +
  'p4t p4s1 p4s2 p4s3 p4n q i1 i2 i3 p5t p5s1 p5s2 p5s3 p5n m1 m2 m3 m4 ask yes no ' +
  // 여기부터는 설명 글에만
  'hstart huse dhard dear dhelp hpriv dpriv hlang').split(' ');

// 웹스토어가 받는 언어 — 폴더 차례 = 올리는 차례(쓰는 사람이 많은 언어부터). 영어는 '공통' 이 맡는다.
const LANGS = [
  ['ko', '한국어'], ['ja', '일본어'], ['zh_CN', '중국어(간체)'], ['zh_TW', '중국어(번체)'], ['th', '태국어'], ['vi', '베트남어'], ['id', '인도네시아어'],
  ['es', '스페인어'], ['pt_BR', '포르투갈어(브라질)'], ['fr', '프랑스어'], ['de', '독일어'], ['ru', '러시아어'], ['ar', '아랍어'], ['hi', '힌디어'],
  ['tr', '터키어'], ['it', '이탈리아어'], ['pl', '폴란드어'], ['pt_PT', '포르투갈어(포르투갈)'], ['ms', '말레이어'], ['fil', '필리핀어'], ['bn', '벵골어'],
  ['he', '히브리어'], ['ta', '타밀어'], ['te', '텔루구어'], ['mr', '마라티어'],
];
const UI_OF = { zh_CN: 'zh-CN', zh_TW: 'zh-TW', pt_BR: 'pt', pt_PT: 'pt', fil: 'tl' };
const FONT = {
  ko: "'Malgun Gothic'", ja: "'Yu Gothic UI', 'Yu Gothic'", zh_CN: "'Microsoft YaHei'", zh_TW: "'Microsoft JhengHei'", th: "'Leelawadee UI'",
  hi: "'Nirmala UI'", bn: "'Nirmala UI'", ta: "'Nirmala UI'", te: "'Nirmala UI'", mr: "'Nirmala UI'",
};
const ALL_FONTS = "'Segoe UI', 'Malgun Gothic', 'Leelawadee UI', 'Nirmala UI', 'Yu Gothic UI', 'Microsoft YaHei', 'Myanmar Text', sans-serif";

// 사진 속 외국어 — 내 언어와 겹치면 다른 언어로
const FOREIGN = {
  video: { ko: '오늘 뭐 먹을까요?', zh: '今天我们吃什么？' },
  chat: { en: ['EN', 'Hi! Are you free tomorrow?', "Yes! Let's have lunch together."], es: ['ES', '¡Hola! ¿Estás libre mañana?', '¡Sí! Almorcemos juntos.'] },
  shop: { th: ['หูฟังไร้สาย', 'หูฟังตัดเสียงรบกวน', 'หูฟังออกกำลังกายกันน้ำ', 'หูฟังมีไมโครโฟน', '฿'], vi: ['tai nghe không dây', 'Tai nghe chống ồn', 'Tai nghe thể thao chống nước', 'Tai nghe có mic', '₫'] },
  prog: { ja: ['ファイル', '編集', '表示', 'ヘルプ', '閉じる前に保存しますか？', '保存', 'キャンセル'], en: ['File', 'Edit', 'View', 'Help', 'Save before closing?', 'Save', 'Cancel'] },
};
const ff = (lang, s) => `<bdi class="ff" lang="${lang}">${s}</bdi>`;
const foreign = (L) => ({
  l: { video: L === 'ko' ? 'zh' : 'ko', chat: L === 'en' ? 'es' : 'en', shop: L === 'th' ? 'vi' : 'th', prog: L === 'ja' ? 'en' : 'ja' },
  video: FOREIGN.video[L === 'ko' ? 'zh' : 'ko'],
  chat: FOREIGN.chat[L === 'en' ? 'es' : 'en'],
  shop: FOREIGN.shop[L === 'th' ? 'vi' : 'th'],
  prog: FOREIGN.prog[L === 'ja' ? 'en' : 'ja'],
});

const uiTable = (l) => new Map(fs.readFileSync(path.join(UI, `ui-${l}.txt`), 'utf8').split(/\r?\n/).filter((x) => x.includes('=')).map((x) => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1).trim()]));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const PUZZLE = '<svg class="pz" viewBox="0 0 24 24"><path d="M20.5 11H19V7a2 2 0 0 0-2-2h-4V3.5a2.5 2.5 0 0 0-5 0V5H4a2 2 0 0 0-2 2v3.8h1.5a2.7 2.7 0 0 1 0 5.4H2V20a2 2 0 0 0 2 2h3.8v-1.5a2.7 2.7 0 0 1 5.4 0V22H17a2 2 0 0 0 2-2v-4h1.5a2.5 2.5 0 0 0 0-5z" fill="currentColor"/></svg>';

function texts(L) {
  const lines = fs.readFileSync(path.join(__dirname, 'store-texts', `${L}.txt`), 'utf8').replace(/\r/g, '').trimEnd().split('\n');
  if (lines.length !== KEYS.length || lines.some((x) => !x.trim())) throw new Error(`${L}: 글 ${lines.length}줄 — ${KEYS.length}줄이어야 한다`);
  const ui = L === 'ko' ? null : uiTable(UI_OF[L] || L);
  const btn = (ko) => { const v = ui ? ui.get(ko) : ko; if (!v) throw new Error(`${L}: 화면 글 표에 '${ko}' 가 없다`); return cap(v); };
  const t = Object.fromEntries(KEYS.map((k, i) => [k, esc(lines[i].trim()).replace('{N}', `<b>${esc(NAMES[L].name)}</b>`)
    .replace('{ML}', btn('내 언어')).replace('{GT}', btn('번역 도우미 받기')).replace('{TH}', btn('번역 도우미')).replace('🧩', PUZZLE)
    .replace(/(Ctrl|Strg) \+ Alt \+ K/, (x) => `<bdi class="nb">${x}</bdi>`)]));
  t.L = L; t.name = NAMES[L].name; t.rtl = /^(ar|he)$/.test(L); t.f = foreign(L); t.ctrl = L === 'de' ? 'Strg' : 'Ctrl';
  t.font = `${FONT[L] ? `${FONT[L]}, ` : ''}${ALL_FONTS}`; t.html = { zh_CN: 'zh-Hans', zh_TW: 'zh-Hant' }[L] || L.replace('_', '-');
  return t;
}

const css = (t, w, h) => `
* { box-sizing: border-box; }
html, body { margin: 0; width: ${w}px; height: ${h}px; overflow: hidden; }
body { font-family: ${t.font}; color: #fff; background: linear-gradient(135deg, #3b82f6 0%, #1e40af 100%); position: relative; ${t.L === 'ko' ? 'word-break: keep-all;' : ''} }
h1, .mi, .dg p { text-wrap: balance; } .step span, .note span { text-wrap: pretty; } ${t.L === 'ja' ? 'body { word-break: auto-phrase; }' : ''}
bdi { unicode-bidi: isolate; } .nb { white-space: nowrap; }
.pz { width: 1em; height: 1em; vertical-align: -.14em; }
.top { position: absolute; left: 56px; right: 56px; top: 30px; height: 48px; display: flex; align-items: center; gap: 14px; font-size: 27px; font-weight: 700; }
.top img { width: 48px; height: 48px; filter: drop-shadow(0 3px 8px rgba(0,0,0,.3)); }
.pill { margin-inline-start: auto; background: #fbbf24; color: #1e293b; border-radius: 999px; padding: 7px 22px 8px; font-size: 24px; font-weight: 700; }
h1 { position: absolute; left: 56px; right: 56px; top: 92px; height: 100px; margin: 0; display: flex; align-items: center; font-size: 56px; line-height: 1.12; font-weight: 800; }
.steps { position: absolute; inset-inline-start: 56px; top: 206px; width: 404px; height: 470px; display: flex; flex-direction: column; justify-content: center; gap: 34px; }
.step { display: flex; gap: 18px; align-items: flex-start; font-size: 34px; line-height: 1.26; font-weight: 600; }
.step i { flex: none; width: 50px; height: 50px; margin-top: -4px; border-radius: 50%; background: #fbbf24; color: #1e293b; font: 800 29px/50px 'Segoe UI'; text-align: center; }
.step span { min-width: 0; overflow-wrap: break-word; }
.scene { position: absolute; inset-inline-end: 56px; top: 206px; width: 732px; height: 470px; }
.note { position: absolute; left: 56px; right: 56px; top: 700px; height: 72px; border-radius: 18px; background: rgba(8,20,70,.42); display: flex; align-items: center; gap: 16px; padding: 0 24px; font-size: 25px; line-height: 1.25; font-weight: 500; }
.note .ic { flex: none; width: 40px; height: 40px; } .note b { font-weight: 800; }
.card { background: #fff; color: #111827; border-radius: 18px; box-shadow: 0 16px 40px rgba(0,0,0,.3); overflow: hidden; }
.fo { color: #6b7280; } .mi { color: #1d4ed8; font-weight: 700; }
[lang=ko].ff { font-family: 'Malgun Gothic'; } [lang=zh].ff { font-family: 'Microsoft YaHei'; } [lang=ja].ff { font-family: 'Yu Gothic UI'; } [lang=th].ff { font-family: 'Leelawadee UI'; } [lang=en].ff, [lang=es].ff, [lang=vi].ff { font-family: 'Segoe UI'; }
`;
const CLOCK = '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#fbbf24"/><path d="M12 6v6.3l4 2.4" stroke="#1e293b" stroke-width="2.4" stroke-linecap="round" fill="none"/></svg>';
const BULB = '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#fbbf24"/><path d="M12 7v.4M12 11v6" stroke="#1e293b" stroke-width="2.8" stroke-linecap="round" fill="none"/></svg>';
const DOWN = '<svg viewBox="0 0 24 24"><path d="M12 3v15M5 12l7 7 7-7" stroke="#f59e0b" stroke-width="3.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const page = (t, title, steps, note, icon, scene, extra) => `<style>${css(t, 1280, 800)}${extra}</style>
<div class="top"><img src="${ICON}"><span>${esc(t.name)}</span><span class="pill">${t.free}</span></div>
<h1 data-fit="36"><span>${title}</span></h1>
<div class="steps" data-fit-steps>${steps.map((s, i) => `<div class="step"><i>${i + 1}</i><span>${s}</span></div>`).join('')}</div>
<div class="scene">${scene}</div>
<div class="note" data-fit="18">${icon}<span>${note}</span></div>`;

const ICONS = {
  v: '<svg viewBox="0 0 48 48"><rect x="3" y="8" width="42" height="32" rx="8" fill="#ef4444"/><path d="M20 17v14l12-7z" fill="#fff"/></svg>',
  c: '<svg viewBox="0 0 48 48"><path d="M24 5C13 5 4 12.6 4 22c0 5.3 2.900 10 7.400 13.100V43l7.300-4.600c1.700.4 3.500.6 5.300.6 11 0 20-7.600 20-17S35 5 24 5z" fill="#2563eb"/><circle cx="15" cy="22" r="3" fill="#fff"/><circle cx="24" cy="22" r="3" fill="#fff"/><circle cx="33" cy="22" r="3" fill="#fff"/></svg>',
  s: '<svg viewBox="0 0 48 48"><path d="M9 15h30l3 26a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z" fill="#f97316"/><path d="M16 19v-5a8 8 0 0 1 16 0v5" stroke="#7c2d12" stroke-width="3.4" fill="none" stroke-linecap="round"/></svg>',
  p: '<svg viewBox="0 0 48 48"><rect x="4" y="7" width="40" height="34" rx="5" fill="#0ea5e9"/><rect x="4" y="7" width="40" height="9" rx="4" fill="#075985"/><rect x="10" y="22" width="20" height="4" rx="2" fill="#fff"/><rect x="10" y="30" width="28" height="4" rx="2" fill="#fff"/></svg>',
};

// 1 시작하기: 네 가지가 어떻게 바뀌는지 한눈에
const tile = (ic, label, fo, mi) => `<div class="card tile"><div class="th">${ICONS[ic]}<span data-fit="20">${label}</span></div><div class="fo" data-fit="17">${fo}</div><div class="dn">${DOWN}</div><div class="mi" data-fit="18"><span>${mi}</span></div></div>`;
const p1 = (t) => page(t, t.p1t, [t.p1s1, t.p1s2, t.p1s3], t.p1n, BULB, `<div class="tiles">
${tile('v', t.lv, ff(t.f.l.video, t.f.video), t.v)}${tile('c', t.lc, ff(t.f.l.chat, t.f.chat[1]), t.c1)}${tile('s', t.ls, ff(t.f.l.shop, t.f.shop[0]), t.q)}${tile('p', t.lp, ff(t.f.l.prog, t.f.prog[4]), t.ask)}</div>`, `
.tiles { display: grid; grid-template-columns: 356px 356px; grid-template-rows: 225px 225px; gap: 20px; }
.tile { padding: 16px 22px 14px; }
.tile .th { display: flex; align-items: center; gap: 12px; font-size: 28px; font-weight: 800; height: 46px; } .tile .th svg { width: 44px; height: 44px; flex: none; } .tile .th span { min-width: 0; flex: 1; white-space: nowrap; overflow: hidden; line-height: 46px; }
.tile .fo { font-size: 25px; height: 40px; margin-top: 10px; white-space: nowrap; overflow: hidden; } .tile .dn { height: 26px; } .tile .dn svg { width: 26px; height: 26px; display: block; }
.tile .mi { font-size: 29px; line-height: 1.2; height: 74px; display: flex; align-items: center; }`);

// 공통판 첫 장: 31개 언어 이름 — 어느 나라 사람이든 자기 말을 찾는다
const NATIVE = ['English', '简体中文', '繁體中文', '粵語', '日本語', '한국어', 'ไทย', 'Tiếng Việt', 'Indonesia', 'Melayu', 'Filipino', 'ខ្មែរ', 'ລາວ', 'မြန်မာ', 'हिन्दी', 'বাংলা', 'اردو', 'தமிழ்', 'తెలుగు', 'मराठी', 'العربية', 'עברית', 'Türkçe', 'Русский', 'Монгол', 'Deutsch', 'Français', 'Español', 'Português', 'Italiano', 'Polski'];
const wall = (t) => page(t, t.p1t, [t.p1s1, t.p1s2, t.p1s3], t.p1n, BULB, `<div class="wall">${NATIVE.map((x) => `<span class="${x === 'မြန်မာ' ? 'my' : ''}"><bdi>${x}</bdi></span>`).join('')}</div>
<div class="four">${[['v', t.lv], ['c', t.lc], ['s', t.ls], ['p', t.lp]].map(([i, x]) => `<div>${ICONS[i]}<b>${x}</b></div>`).join('')}</div>`, `
.wall { display: flex; flex-wrap: wrap; gap: 11px; justify-content: center; align-content: flex-start; } .wall span { background: #fff; color: #1e3a8a; font-weight: 700; font-size: 27px; line-height: 1.3; height: 47px; padding: 5px 17px; border-radius: 999px; box-shadow: 0 5px 14px rgba(0,0,0,.2); }
.wall .my { line-height: 1.5; font-size: 24px; }
.four { position: absolute; left: 0; right: 0; bottom: 0; display: flex; gap: 14px; } .four div { flex: 1; background: rgba(8,20,70,.42); border-radius: 16px; padding: 12px 4px 10px; display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 25px; } .four svg { width: 46px; height: 46px; }`);

// 2 영상 — 처음 2초(준비)와 그 뒤(말에 맞춰)를 색 막대로
const STREET = `<svg viewBox="0 0 732 366" preserveAspectRatio="xMidYMid slice" style="position:absolute;inset:0;width:100%;height:100%">
<defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e1b4b"/><stop offset=".6" stop-color="#7c3aed"/><stop offset="1" stop-color="#fb923c"/></linearGradient></defs>
<rect width="732" height="366" fill="url(#sk)"/><circle cx="612" cy="66" r="30" fill="#fde68a"/>
<g fill="#312e81"><rect x="0" y="150" width="92" height="216"/><rect x="92" y="110" width="70" height="256"/><rect x="560" y="130" width="84" height="236"/><rect x="644" y="168" width="88" height="198"/></g>
<g fill="#fde68a" opacity=".85"><rect x="16" y="170" width="16" height="18"/><rect x="52" y="170" width="16" height="18"/><rect x="16" y="208" width="16" height="18"/><rect x="108" y="130" width="14" height="18"/><rect x="134" y="166" width="14" height="18"/><rect x="576" y="152" width="16" height="18"/><rect x="608" y="190" width="16" height="18"/><rect x="664" y="190" width="16" height="18"/><rect x="696" y="226" width="16" height="18"/></g>
<path d="M0 70Q180 130 366 84T732 96" stroke="#1e1b4b" stroke-width="3" fill="none"/><g fill="#fbbf24"><circle cx="70" cy="94" r="8"/><circle cx="160" cy="108" r="8"/><circle cx="250" cy="106" r="8"/><circle cx="340" cy="92" r="8"/><circle cx="430" cy="78" r="8"/><circle cx="520" cy="78" r="8"/></g>
<rect x="0" y="322" width="732" height="44" fill="#292524"/>
<g><path d="M168 340c0-70 30-98 68-98s68 28 68 98z" fill="#f43f5e"/><circle cx="236" cy="200" r="42" fill="#3f2a1d"/><ellipse cx="240" cy="206" rx="33" ry="35" fill="#fcd9b6"/><path d="M205 198c8-22 40-30 68-12-2-26-20-36-38-36-20 0-36 18-30 48z" fill="#3f2a1d"/><circle cx="234" cy="206" r="4" fill="#1f2937"/><circle cx="256" cy="206" r="4" fill="#1f2937"/><path d="M237 220q9 9 18 0" stroke="#b91c1c" stroke-width="4" fill="none" stroke-linecap="round"/></g>
<g><path d="M418 340c0-72 30-102 68-102s68 30 68 102z" fill="#0ea5e9"/><ellipse cx="482" cy="200" rx="34" ry="37" fill="#f5c9a0"/><path d="M446 198c-4-38 20-50 40-50 26 0 40 20 34 52-4-4-6-12-8-20-20 4-46 2-58-6-2 8-4 18-8 24z" fill="#111827"/><circle cx="466" cy="202" r="4" fill="#1f2937"/><circle cx="488" cy="202" r="4" fill="#1f2937"/><path d="M468 217q9 8 18 0" stroke="#9a3412" stroke-width="4" fill="none" stroke-linecap="round"/></g>
<rect x="296" y="292" width="134" height="12" rx="6" fill="#a16207"/><rect x="354" y="300" width="18" height="60" fill="#854d0e"/><path d="M330 270a34 22 0 0 0 66 0z" fill="#fff"/><path d="M344 262q6-10 0-20M362 262q6-10 0-20M380 262q6-10 0-20" stroke="#fff" stroke-width="4" fill="none" opacity=".7" stroke-linecap="round"/></svg>`;
const p2 = (t) => page(t, t.p2t, [t.p2s1, t.p2s2, t.p2s3], t.p2n, CLOCK, `<div class="card player">${STREET}
<div class="say" dir="ltr">${ff(t.f.l.video, t.f.video)}</div><div class="sub"><span>${t.v}</span></div><div class="bar" dir="ltr"><svg viewBox="0 0 24 24"><path d="M6 4v16l13-8z" fill="#fff"/></svg><div class="tr"><i></i></div></div></div>
<div class="line"><div class="a" data-fit="16"><span>${t.p2a}</span></div><div class="b" data-fit="16"><span>${t.p2b}</span></div></div>`, `
.player { position: absolute; left: 0; right: 0; top: 0; height: 396px; background: #000; }
.say { position: absolute; left: 262px; top: 84px; background: #fff; color: #374151; border-radius: 18px; padding: 8px 20px; font-size: 28px; font-weight: 600; white-space: nowrap; } .say::after { content: ''; position: absolute; left: 26px; bottom: -18px; border: 10px solid transparent; border-top-color: #fff; border-left-color: #fff; }
.sub { position: absolute; left: 16px; right: 16px; bottom: 44px; text-align: center; font-size: 38px; font-weight: 700; line-height: 1.4; text-shadow: 0 0 3px #000; color: #fff; } .sub span { background: rgba(0,0,0,.66); border-radius: 6px; padding: .04em .4em; -webkit-box-decoration-break: clone; }
.bar { position: absolute; left: 0; right: 0; bottom: 0; height: 36px; background: rgba(0,0,0,.6); display: flex; align-items: center; gap: 14px; padding: 0 16px; } .bar svg { width: 24px; } .tr { flex: 1; height: 6px; background: rgba(255,255,255,.35); border-radius: 3px; } .tr i { display: block; width: 24%; height: 6px; background: #ef4444; border-radius: 3px; }
.line { position: absolute; left: 0; right: 0; bottom: 0; height: 58px; display: flex; gap: 8px; font-weight: 700; } .line div { font-size: 24px; height: 58px; display: flex; align-items: center; justify-content: center; text-align: center; padding: 0 10px; line-height: 1.12; min-width: 0; white-space: nowrap; overflow: hidden; } .line .a { flex: 5; background: #fbbf24; color: #1e293b; border-radius: 14px; } .line .b { flex: 6; background: #22c55e; color: #052e16; border-radius: 14px; }`);

// 3 메신저 — 실제 모양(받은 글 아래 뜻, 보낸 글 아래 되옮긴 뜻, 입력칸 위 'Enter → EN')
const p3 = (t) => page(t, t.p3t, [t.p3s1, t.p3s2, t.p3s3], t.p3n, BULB, `<div class="card chat"><div class="hd"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="20" fill="#93c5fd"/><circle cx="20" cy="16" r="7" fill="#fff"/><path d="M7 35a13.500 11 0 0 1 26 0A20 20 0 0 1 7 35z" fill="#fff"/></svg><b>Alex</b></div>
<div class="bb in"><div class="o">${ff(t.f.l.chat, t.f.chat[1])}</div><div class="m">${t.c1}</div></div>
<div class="bb me"><div class="o">${ff(t.f.l.chat, t.f.chat[2])}</div><div class="m">${t.c2}</div></div>
<div class="ft"><div class="chip"><bdi>Enter → ${t.f.chat[0]}</bdi></div><div class="box"><span>${t.c3}</span><u></u></div></div></div>`, `
.chat { height: 100%; position: relative; display: flex; flex-direction: column; } .hd { height: 58px; border-bottom: 1px solid #e5e7eb; display: flex; align-items: center; gap: 14px; padding: 0 22px; font-size: 25px; } .hd svg { width: 40px; height: 40px; }
.bb { margin: 15px 22px 0; padding: 10px 20px 11px; border-radius: 24px; max-width: 590px; font-size: 25px; line-height: 1.28; } .bb .m { margin-top: 6px; padding-top: 6px; border-top: 2px solid rgba(128,128,128,.35); font-size: 28px; font-weight: 700; }
.in { align-self: flex-start; background: #f1f2f5; } .in .o { color: #4b5563; } .in .m { color: #1d4ed8; } .me { align-self: flex-end; background: #2563eb; color: #fff; } .me .o { opacity: .92; } .me .m { border-top-color: rgba(255,255,255,.45); color: #fde68a; }
.ft { position: absolute; left: 22px; right: 22px; bottom: 18px; } .chip { position: absolute; inset-inline-end: 6px; top: -38px; background: #0f146e; color: #fff; border-radius: 999px; font-size: 20px; font-weight: 700; padding: 3px 18px 5px; } .box { height: 60px; border-radius: 30px; background: #f1f2f5; border: 3px solid #93c5fd; display: flex; align-items: center; padding: 0 24px; font-size: 27px; font-weight: 600; } .box u { width: 3px; height: 32px; background: #2563eb; margin-inline-start: 6px; }`);

// 4 검색·쇼핑
const HEAD = (a, b) => `<svg viewBox="0 0 208 128"><rect width="208" height="128" fill="${b}"/><path d="M64 74V62a40 40 0 0 1 80 0v12" stroke="${a}" stroke-width="10" fill="none"/><rect x="50" y="66" width="28" height="44" rx="12" fill="${a}"/><rect x="130" y="66" width="28" height="44" rx="12" fill="${a}"/></svg>`;
const SPORT = (a, b) => `<svg viewBox="0 0 208 128"><rect width="208" height="128" fill="${b}"/><path d="M76 78V54a20 20 0 0 0-40 0" stroke="${a}" stroke-width="8" fill="none" stroke-linecap="round" transform="translate(16 0)"/><path d="M132 78V54a20 20 0 0 1 40 0" stroke="${a}" stroke-width="8" fill="none" stroke-linecap="round" transform="translate(-16 0)"/><rect x="80" y="70" width="22" height="32" rx="10" fill="${a}"/><rect x="106" y="70" width="22" height="32" rx="10" fill="${a}"/><path d="M28 104c8-8 14-8 22 0s14 8 22 0M136 104c8-8 14-8 22 0s14 8 22 0" stroke="#38bdf8" stroke-width="6" fill="none" stroke-linecap="round"/></svg>`;
const MIC = (a, b) => `<svg viewBox="0 0 208 128"><rect width="208" height="128" fill="${b}"/><path d="M64 70V60a40 40 0 0 1 80 0v10" stroke="${a}" stroke-width="8" fill="none"/><rect x="50" y="62" width="26" height="38" rx="12" fill="${a}"/><rect x="132" y="62" width="26" height="38" rx="12" fill="${a}"/><path d="M146 98q0 16-30 15" stroke="${a}" stroke-width="5" fill="none"/><rect x="92" y="104" width="28" height="16" rx="8" fill="${a}"/></svg>`;
const price = (c, n) => (c === '฿' ? `฿${n}` : `${n - 200}.000 ₫`);
const p4 = (t) => page(t, t.p4t, [t.p4s1, t.p4s2, t.p4s3], t.p4n, BULB, `<div class="card shop">
<div class="typed"><b data-fit="18">${t.q}</b><kbd dir="ltr">Enter ⏎</kbd></div><div class="dnn">${DOWN}</div>
<div class="sb">${ff(t.f.l.shop, t.f.shop[0])}<i><svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6" stroke="#fff" stroke-width="3" fill="none"/><path d="M15 15l5 5" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg></i></div>
<div class="items">${[[HEAD('#1e3a8a', '#dbeafe'), 1, t.i1, 890], [SPORT('#047857', '#d1fae5'), 2, t.i2, 590], [MIC('#be123c', '#ffe4e6'), 3, t.i3, 450]].map(([g, n, x, p]) => `<div class="it">${g}<div class="fo" data-fit="13">${ff(t.f.l.shop, t.f.shop[n])}</div><div class="mi" data-fit="17"><span>${x}</span></div><b class="pr"><bdi>${price(t.f.shop[4], p)}</bdi></b></div>`).join('')}</div></div>`, `
.shop { height: 100%; padding: 20px 22px; } .typed { display: flex; align-items: center; gap: 14px; height: 54px; border: 3px solid #93c5fd; border-radius: 12px; padding-inline: 20px 8px; color: #1d4ed8; } .typed b { font-size: 29px; white-space: nowrap; overflow: hidden; min-width: 0; flex: 1; } .typed kbd { font: 700 21px 'Segoe UI', 'Segoe UI Symbol'; background: #e0e7ff; color: #1e3a8a; border-radius: 8px; padding: 5px 14px; white-space: nowrap; }
.dnn { height: 30px; text-align: center; } .dnn svg { width: 28px; height: 28px; } .sb { height: 54px; border: 3px solid #f97316; border-radius: 12px; display: flex; align-items: center; padding-inline-start: 20px; font-size: 28px; font-weight: 600; color: #374151; } .sb i { margin-inline-start: auto; width: 70px; height: 100%; background: #f97316; display: flex; align-items: center; justify-content: center; } .sb i svg { width: 32px; }
.items { display: flex; gap: 16px; margin-top: 18px; } .it { flex: 1; min-width: 0; } .it > svg { width: 100%; height: 128px; border-radius: 12px; display: block; } .it .fo { font-size: 18px; height: 28px; margin-top: 6px; white-space: nowrap; overflow: hidden; } .it .mi { font-size: 23px; line-height: 1.2; height: 58px; display: flex; align-items: center; } .pr { display: block; font-size: 24px; color: #ea580c; margin-top: 2px; }`);

// 5 윈도우 프로그램
const win = (cls, w, rtl) => `<div class="card win ${cls}" dir="${rtl ? 'rtl' : 'ltr'}"><div class="tb" dir="ltr"><span></span><em>–</em><em>□</em><em>✕</em></div><div class="mn" data-fit="14">${w.slice(0, 4).map((x) => `<span>${x}</span>`).join('')}</div>
<div class="dg"><p data-fit="20"><span>${w[4]}</span></p><div class="bt"><b data-fit="15"><span>${w[5]}</span></b><s data-fit="15"><span>${w[6]}</span></s></div></div></div>`;
const p5 = (t) => page(t, t.p5t, [t.p5s1, t.p5s2, t.p5s3], t.p5n, BULB, `<div class="pc" dir="ltr">${win('w1', t.f.prog.map((x) => ff(t.f.l.prog, x)), false)}
<div class="keys" dir="ltr"><div><kbd>${t.ctrl}</kbd>+<kbd>Alt</kbd>+<kbd>K</kbd></div><svg viewBox="0 0 120 40"><path d="M6 8q50 30 98 16M92 10l16 13-18 12" stroke="#fbbf24" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></div>${win('w2', [t.m1, t.m2, t.m3, t.m4, t.ask, t.yes, t.no], t.rtl)}</div>`, `
.pc { position: absolute; inset: 0; } .win { position: absolute; width: 468px; height: 240px; border-radius: 12px; } .w1 { left: 0; top: 0; } .w1 .dg, .w1 .mn { color: #4b5563; } .w2 { right: 5px; bottom: 5px; height: 252px; box-shadow: 0 0 0 5px #fbbf24, 0 20px 50px rgba(0,0,0,.45); }
.tb { height: 34px; background: #1f2937; color: #fff; display: flex; align-items: center; gap: 18px; padding: 0 16px; font-size: 17px; } .tb span { flex: 1; } .tb em { font-style: normal; } .mn { height: 42px; background: #f3f4f6; display: flex; align-items: center; gap: 24px; padding: 0 18px; font-size: 22px; font-weight: 600; white-space: nowrap; } .w2 .mn, .w2 .dg p { color: #1d4ed8; }
.dg { padding: 12px 24px 0; text-align: center; } .dg p { margin: 0; height: 84px; display: flex; align-items: center; justify-content: center; font-size: 30px; line-height: 1.2; font-weight: 700; } .bt { display: flex; gap: 16px; justify-content: center; margin-top: 8px; } .bt b, .bt s { text-decoration: none; width: 180px; height: 48px; border-radius: 8px; font-size: 23px; line-height: 1.1; font-weight: 700; display: flex; align-items: center; justify-content: center; padding: 0 10px; } .bt b { background: #2563eb; color: #fff; } .bt s { background: #e5e7eb; color: #374151; } .w1 .bt b { background: #9ca3af; }
.keys { position: absolute; left: -6px; width: 250px; bottom: 70px; text-align: center; font-size: 26px; font-weight: 800; } .keys div { display: flex; gap: 6px; align-items: center; justify-content: center; } .keys svg { width: 120px; margin-top: 16px; } .keys kbd { font: 800 24px 'Segoe UI'; color: #1e293b; background: #fff; border-radius: 10px; padding: 9px 11px 11px; box-shadow: 0 5px 0 #94a3b8; }`);

const smallTile = (t) => `<style>${css(t, 440, 280)}</style><img src="${ICON}" style="position:absolute;left:28px;top:30px;width:92px;height:92px;filter:drop-shadow(0 8px 18px rgba(0,0,0,.35))">
<div style="position:absolute;left:138px;top:38px;right:14px;font-size:36px;font-weight:800;line-height:1.05">${t.name}</div>
<div style="position:absolute;left:26px;right:26px;bottom:28px;display:flex;justify-content:space-between">${['v', 'c', 's', 'p'].map((i) => `<div style="width:86px;height:86px;border-radius:20px;background:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 8px 20px rgba(0,0,0,.25)"><div style="width:56px;height:56px">${ICONS[i]}</div></div>`).join('')}</div>`;
const marquee = (t) => `<style>${css(t, 1400, 560)}
.ch { display: flex; align-items: center; gap: 13px; background: #fff; border-radius: 999px; padding: 12px 22px; font-size: 23px; font-weight: 700; color: #1d4ed8; box-shadow: 0 8px 22px rgba(0,0,0,.25); white-space: nowrap; } .ch svg { width: 44px; height: 44px; } .ch i { font-style: normal; color: #6b7280; font-weight: 600; } .ch em { font-style: normal; color: #f59e0b; }</style>
<img src="${ICON}" style="position:absolute;left:80px;top:110px;width:190px;height:190px;filter:drop-shadow(0 14px 30px rgba(0,0,0,.38))">
<div style="position:absolute;left:80px;top:330px;width:560px"><div style="font-size:62px;font-weight:800;line-height:1.1">${t.name}</div><div style="margin-top:12px;font-size:30px;font-weight:600">${t.free}</div></div>
<div style="position:absolute;left:630px;top:104px;display:flex;flex-direction:column;gap:20px;align-items:flex-start">${[['v', t.f.video, t.v, 'video'], ['c', t.f.chat[1], t.c1, 'chat'], ['s', t.f.shop[0], t.q, 'shop'], ['p', t.f.prog[4], t.ask, 'prog']].map(([i, a, b, k]) => `<div class="ch">${ICONS[i]}<i>${ff(t.f.l[k], a)}</i><em>→</em><span>${b}</span></div>`).join('')}</div>`;

// 칸보다 긴 글은 글자를 줄인다(가장 작은 크기까지). 그래도 넘치거나 너무 작아지면 알려 준다.
const FIT = `(() => { const bad = [];
 const over = (e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1;
 for (const e of document.querySelectorAll('[data-fit]')) { let s = parseFloat(getComputedStyle(e).fontSize); const min = +e.dataset.fit; while (over(e) && s > min) { s -= 1; e.style.fontSize = s + 'px'; } if (over(e)) bad.push('넘침 ' + e.textContent.trim().slice(0, 60) + ' ' + e.scrollWidth + 'x' + e.scrollHeight + '>' + e.clientWidth + 'x' + e.clientHeight); else if (s <= min) bad.push('가장 작게 ' + e.textContent.trim().slice(0, 50)); }
 for (const e of document.querySelectorAll('[data-fit-steps]')) { let s = 34; const fits = () => !over(e) && e.lastElementChild.getBoundingClientRect().bottom <= e.getBoundingClientRect().bottom + 1 && e.firstElementChild.getBoundingClientRect().top >= e.getBoundingClientRect().top - 1; while (!fits() && s > 23) { s -= 1; e.querySelectorAll('.step').forEach((x) => (x.style.fontSize = s + 'px')); e.style.gap = Math.max(18, s - 2) + 'px'; } if (!fits()) bad.push('단계 글이 넘침'); else if (s < 26) bad.push('단계 글이 작음 ' + s); }
 const chip = document.querySelector('.ft .chip'), me = document.querySelector('.bb.me'); if (chip && me) { const g = chip.getBoundingClientRect().top - me.getBoundingClientRect().bottom; if (g < 4) { document.querySelectorAll('.bb .m').forEach((x) => (x.style.fontSize = '25px')); document.querySelectorAll('.bb').forEach((x) => { x.style.fontSize = '22px'; x.style.marginTop = '11px'; x.style.maxWidth = '650px'; }); const g2 = chip.getBoundingClientRect().top - me.getBoundingClientRect().bottom; if (g2 < 2) bad.push('말풍선이 입력칸에 닿음 ' + Math.round(g2)); } }
 const b = document.querySelector('.box'); if (b && over(b)) bad.push('입력칸 글 넘침'); const sub = document.querySelector('.sub'); if (sub && sub.scrollHeight > 120) bad.push('자막 세 줄');
 const st = document.querySelector('.steps'), sc = document.querySelector('.scene'); if (st && sc) { const a = st.getBoundingClientRect(), b = sc.getBoundingClientRect(); if (a.left < b.right && b.left < a.right) bad.push('글과 그림이 겹침'); for (const e of sc.querySelectorAll('*')) { const r = e.getBoundingClientRect(); if (r.width && (r.right > b.right + 6 || r.left < b.left - 8) && !e.closest('svg')) { bad.push('그림 밖으로 나감 ' + (e.className || e.tagName) + ' ' + e.textContent.trim().slice(0, 40)); break; } } }
 return bad; })()`;

// 스토어 설명 글(설명.txt) — 사진과 같은 말로 된 사용 방법 + 2초 안내 + 개인정보. 16,000자까지.
const plain = (s) => s.replace(/<svg[\s\S]*?<\/svg>/g, '🧩').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
// '무료 · 31개 언어' 의 '31개 언어' 로 '21개 언어' 를 만든다(러시아어·폴란드어는 수에 따라 꼴이 다르다)
const count = (t, n) => ({ ru: { 21: '21 язык', 24: '24 языка' }, pl: { 21: '21 języków', 24: '24 języki' }, bn: { 21: '২১টি ভাষা', 24: '২৪টি ভাষা' } }[t.L] || {})[n] || t.free.split('·')[1].trim().replace('31', n);
const LINKS = { ko: 'PRIVACY.md' };
// 확장 창의 '사용 책임 · 자료 출처' 와 같은 글(src/popup.html). 다른 언어는 화면 글 표에서, 포르투갈(pt_PT)은 표가 브라질 글이라 낱말 하나를 바꾼다.
const ABOUT = ['사용 책임 · 자료 출처', '번역은 틀릴 수 있습니다. 계약·돈·건강·법률처럼 중요한 일에는 절대 사용하지 마세요.',
  '이 프로그램은 취미 생활에 약간의 도움을 주는 무료 프로그램이며, 있는 그대로 제공합니다. 사용해서 생긴 모든 불이익과 손해는 사용자 본인의 책임이며, 법이 허용하는 범위에서 개발자는 어떤 책임도 지지 않습니다. 이 내용에 동의하는 분만 사용하세요.', '번역에 쓴 자료'];
function about(L) {
  const ui = L === 'ko' ? null : uiTable(UI_OF[L] || L);
  return ABOUT.map((ko) => {
    const v = ui ? ui.get(ko) : ko;
    if (!v) throw new Error(`${L}: 화면 글 표에 '${ko}' 가 없다`);
    return L === 'pt_PT' ? v.replace('o desenvolvedor', 'o programador') : v;
  });
}
function describe(t) {
  const steps = (...a) => a.map((s, i) => `${i + 1}. ${s}`);
  const [duty, wrong, asIs, data] = about(t.L);
  const L = [NAMES[t.L].desc, '', `■ ${t.hstart}`, ...steps(t.p1s1, t.p1s2, t.p1s3), `- ${t.p1n}`, '',
    `■ ${t.p2t}`, ...steps(t.p2s1, t.p2s2, t.p2s3), `- ⏱ ${t.p2n}`, `- ${t.dhard}`, `- ${t.dear} (🎧 ${count(t, 21)} · 🔊 ${count(t, 24)})`, '',
    `■ ${t.p3t}`, ...steps(t.p3s1, t.p3s2, t.p3s3), `- ${t.p3n}`, '',
    `■ ${t.p4t}`, ...steps(t.p4s1, t.p4s2, t.p4s3), `- ${t.p4n}`, '',
    `■ ${t.p5t}`, ...steps(t.p5s1, t.p5s2, t.p5s3), `- ${t.p5n}`, `- ${t.dhelp}`, '',
    `■ ${t.hpriv}`, `- ${t.dpriv}`, `- https://raw.githubusercontent.com/wotjq2/th-korean/main/${LINKS[t.L] || 'PRIVACY.en.md'}`, '',
    `■ ${duty}`, `- ${wrong}`, `- ${asIs}`, `- ${data}: https://github.com/wotjq2/th-korean-glossary/blob/main/SOURCES.md`, '',
    `■ ${t.hlang} (31)`, NATIVE.join(' · ')];
  const s = L.map(plain).join('\n') + '\n';
  if (s.length > 16000) throw new Error(`${t.L}: 설명이 ${s.length}자 — 16,000자까지`);
  // 자료 이름을 늘어놓았다가 1.39.4 가 거부됐다(2026-12-24, Yellow Argon '불필요한 키워드') — 이름은 SOURCES.md 와 확장 창에만
  if (/OpenSubtitles|OPUS|\bTED\b|Tatoeba|Global Voices|Wiktionary|Basic Korean Dictionary|National Institute/.test(s)) throw new Error(`${t.L}: 스토어 설명에 자료 이름을 넣지 않는다`);
  return s;
}

module.exports = { KEYS, LANGS, UI_OF };
// 글만: node extension/make-store-images.js --text [언어 …] — 사진은 그대로 두고 설명.txt 만 다시 쓴다
const DIRS = [['00-공통(영어)', 'en'], ...LANGS.map(([L, name], i) => [`${String(i + 1).padStart(2, '0')}-${name}`, L])];
if (require.main === module && process.argv.includes('--text')) {
  let n = 0;
  for (const [dir, L] of DIRS) if (!only.length || only.includes(L)) { fs.writeFileSync(path.join(OUT, dir, '설명.txt'), describe(texts(L))); n++; }
  console.log(`설명.txt ${n}개를 다시 썼습니다`);
} else if (require.main === module) (async () => {
  const tmp = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'storeimg-'));
  const c = await launch({ profile: path.join(tmp, 'profile'), hostRules: 'MAP * ~NOTFOUND', lang: 'ko' });
  let bad = 0;
  try {
    const tab = await c.tab();
    const draw = async (t, html, w, h, out) => {
      const file = path.join(tmp, 'page.html');
      fs.writeFileSync(file, `<!doctype html><html lang="${t.html}" dir="${t.rtl ? 'rtl' : 'ltr'}"><meta charset="utf-8"><body>${html}`);
      await c.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }, tab.s);
      await tab.go(pathToFileURL(file).href);
      await tab.until('document.fonts.ready.then(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0))', 10000, '그림 읽힘');
      await sleep(120);
      for (const x of await tab.ev(FIT)) { bad++; console.log(`  ${t.L} ${path.basename(out)}: ${x}`); }
      const { data } = await c.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: w, height: h, scale: 1 } }, tab.s);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, Buffer.from(data, 'base64'));
    };
    const run = async (dir, t, first) => {
      let n = 0;
      for (const p of [first, p2, p3, p4, p5]) await draw(t, p(t), 1280, 800, path.join(OUT, dir, `${++n}.png`));
      fs.writeFileSync(path.join(OUT, dir, '설명.txt'), describe(t));
      console.log('만듦', dir);
    };
    if (!only.length || only.includes('en')) {
      const en = texts('en');
      await run('00-공통(영어)', en, wall);
      await draw(en, smallTile(en), 440, 280, path.join(OUT, '00-공통(영어)', '작은타일-440x280.png'));
      await draw(en, marquee(en), 1400, 560, path.join(OUT, '00-공통(영어)', '큰타일-1400x560.png'));
    }
    for (const [i, [L, name]] of LANGS.entries()) if (!only.length || only.includes(L)) await run(`${String(i + 1).padStart(2, '0')}-${name}`, texts(L), p1);
  } finally {
    await c.close();
  }
  console.log(bad ? `손볼 것 ${bad}` : '넘치는 글 없음');
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
