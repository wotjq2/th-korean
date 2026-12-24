// 시험용: 번역 도우미 엔진(line-helper/engine.js)을 띄울 때 `node -r` 로 먼저 불러 인터넷을 막는다.
// 구글 번역은 ENGINE_MT=ok 면 가짜 답('<원문>?API', load.js 와 같은 꼴), 아니면 막힌 구글(429 'Sorry' 쪽).
// 화면 글 표(ui-<언어>.txt)는 ENGINE_UI 에 준 글로. 그 밖의 주소(GitHub 스크립트·용어집·설정)는 404 — 엔진은 TH_KOREAN_SRC 의 스크립트를 쓴다.
'use strict';

// 진짜 구글처럼 한국어가 아닌 말로 옮긴 답에는 한글이 남지 않게('k글자수')
function fakeMt(url) {
  const ko = /[?&]tl=ko(&|$)/.test(url);
  const qs = [...url.matchAll(/[?&]q=([^&]*)/g)]
    .map((m) => decodeURIComponent(m[1].replace(/\+/g, ' ')))
    .map((q) => (ko ? q : q.replace(/[ㄱ-ㆎ가-힣]+/g, (h) => `k${h.length}`)));
  if (url.includes('translate_a/t')) return JSON.stringify(qs.map((q) => q + '?API'));
  const q = qs[0] || '';
  return JSON.stringify([[[q.split('\n').map((l) => l + '?API').join('\n'), q]]]);
}

// ENGINE_TABLE = { "원문": { "lang": "zh-CN", "ja": "번역", … } } 이면 그 답(진짜 구글처럼 sl=auto 면 알아본 언어를 함께, 이미 그 언어인 글은 그대로).
const TABLE = process.env.ENGINE_TABLE ? JSON.parse(process.env.ENGINE_TABLE) : null;
const asked = [];
function tableMt(url) {
  const p = new URL(url).searchParams, to = p.get('tl'), auto = p.get('sl') === 'auto';
  const one = (q) => { asked.push(q); const r = TABLE[q] || {}; return [r[to] || q, r.lang || 'en']; };
  if (url.includes('translate_a/t')) return JSON.stringify(p.getAll('q').map((q) => { const [t, l] = one(q); return auto ? [t, l] : t; }));
  const lines = (p.get('q') || '').split('\n').map(one);
  return JSON.stringify([[[lines.map((x) => x[0]).join('\n'), p.get('q')]], null, lines[0][1]]);
}

globalThis.fetch = async (url) => {
  const u = String(url);
  if (TABLE && u.includes('translate.googleapis.com')) {
    const body = tableMt(u);
    if (process.env.ENGINE_ASKED) require('fs').writeFileSync(process.env.ENGINE_ASKED, JSON.stringify(asked));
    return new Response(body, { status: 200, headers: { 'content-type': 'application/json' } });
  }
  if (u.includes('translate.googleapis.com')) {
    if (process.env.ENGINE_MT === 'ok') return new Response(fakeMt(u), { status: 200, headers: { 'content-type': 'application/json' } });
    return new Response('<html><body>Sorry... your computer may be sending automated queries.</body></html>', {
      status: 429,
      headers: { 'content-type': 'text/html' },
    });
  }
  if (process.env.ENGINE_UI && /\/ui-[\w-]+\.txt/.test(u)) return new Response(process.env.ENGINE_UI, { status: 200, headers: { 'content-type': 'text/plain' } });
  return new Response('not found', { status: 404 });
};
