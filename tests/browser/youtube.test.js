// 유튜브 보통 영상의 자막 파일(1.39.3) — 가장 많이 쓰는 길인데 크롬 시험이 없었다. 진짜 유튜브는 시험용 크롬에 자막 파일을 빈 답으로
// 주므로(2026-12-24 확인, 확장이 없어도 같다) 가짜 www.youtube.com 으로 본다: 플레이어는 자막(CC) 단추를 켤 때만 /api/timedtext 를
// 부르고, 확장은 그 주소에서 언어만 바꿔 자막 파일을 받아 내 언어로 옮겨 띄운다.
//  - 사람이 만든 영어 자막 + 영어 자동 자막 → 사람 자막을 내 언어로(한국어·스페인어·아랍어 사용자 모두 같은 길)
//  - 사람이 만든 내 언어 자막이 있으면 → 그대로(구글에 안 묻는다)
//  - 내 언어로 말하는 영상 → 자막을 덧붙이지 않고, 자막 파일을 부르지도 않는다
'use strict';
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { open } = require('./lib/session');
const { sleep } = require('./lib/chrome');

const T = { timeout: 60000 };
const json3 = (lines) => JSON.stringify({ wireMagic: 'pb3', events: lines.map(([a, b, t]) => ({ tStartMs: a, dDurationMs: b - a, segs: [{ utf8: t }] })) });

// 영상 id → { 자막 이름('en' 사람 것, 'en:asr' 자동): 줄 }
const VIDEOS = {
  engHumanSub: {
    en: [[0, 7000, 'The library closes at nine tonight.'], [7000, 300000, 'Please return the books before then.']],
    'en:asr': [[0, 7000, 'library closes nine tonight'], [7000, 300000, 'please return books']],
  },
  spaHumanSub: { en: [[0, 300000, 'The library closes at nine tonight.']], es: [[0, 300000, 'La biblioteca cierra a las nueve.']], 'en:asr': [[0, 300000, 'library closes']] },
  spokenSpani: { 'es:asr': [[0, 300000, 'hola a todos']] },
};

// 가짜 재생 화면 — 확장이 쓰는 것만: #movie_player(getPlayerResponse·toggleSubtitlesOn·getOption), 자막 단추, 재생 중인 <video>
const watch = (id) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${id} - YouTube</title></head>
<body style="margin:0;background:#0f0f0f"><div id="movie_player" class="html5-video-player" style="position:relative;width:960px;height:540px;margin:20px">
<div class="html5-video-container"><video class="html5-main-video" muted playsinline style="width:960px;height:540px"></video></div>
<div class="ytp-chrome-bottom"><div class="ytp-right-controls"><button class="ytp-subtitles-button ytp-button" aria-pressed="false">CC</button></div></div></div>
<script>
const names = ${JSON.stringify(Object.keys(VIDEOS[id] || {}))};
const p = document.getElementById('movie_player'), cc = document.querySelector('.ytp-subtitles-button'), v = document.querySelector('video');
const url = (n) => { const [lang, kind] = n.split(':'); return '/api/timedtext?v=${id}&lang=' + lang + (kind ? '&kind=' + kind : ''); };
p.getPlayerResponse = () => ({ videoDetails: { videoId: '${id}', title: 'Test ${id}', author: 'Tester' }, captions: { playerCaptionsTracklistRenderer: { captionTracks: names.map((n) => ({ baseUrl: url(n), languageCode: n.split(':')[0], ...(n.includes(':') ? { kind: 'asr' } : {}) })) } } });
const set = (on) => { cc.setAttribute('aria-pressed', String(on)); if (on) fetch(url(names.find((n) => n.endsWith(':asr')) || names[0]) + '&pot=abc&fmt=json3&c=WEB').then((r) => r.text()); };
cc.onclick = () => set(cc.getAttribute('aria-pressed') !== 'true');
p.toggleSubtitlesOn = () => set(true); p.toggleSubtitles = () => cc.click();
p.getOption = () => (cc.getAttribute('aria-pressed') === 'true' ? { languageCode: 'en' } : {});
const c = document.createElement('canvas'); c.width = 320; c.height = 180; const g = c.getContext('2d');
setInterval(() => { g.fillStyle = 'hsl(' + ((Date.now() / 20) % 360) + ',50%,30%)'; g.fillRect(0, 0, 320, 180); }, 50);
v.srcObject = c.captureStream(15); v.play();
</script></body></html>`;

const PAGES = {
  'www.youtube.com': (u) => {
    if (u.pathname === '/watch') return watch(u.searchParams.get('v'));
    if (u.pathname === '/api/timedtext') {
      const q = u.searchParams;
      const lines = q.get('pot') && (VIDEOS[q.get('v')] || {})[q.get('lang') + (q.get('kind') ? `:${q.get('kind')}` : '')];
      return { type: 'application/json; charset=utf-8', body: lines ? json3(lines) : '' }; // 없는 자막·보안 표 없는 주소는 진짜처럼 빈 답
    }
    return { code: 404, type: 'text/plain', body: 'no' };
  },
};

describe('유튜브 자막 파일', () => {
  let S;
  let t;
  const shown = (want, label) => t.until(`(() => { const e = document.querySelector('.lzk-dubsub'); const s = e && !e.hidden ? e.textContent : ''; return s.includes(${JSON.stringify(want)}) && s; })()`, 25000, label);
  const go = async (lang, id) => {
    await S.setMyLang(lang);
    await t.go(`https://www.youtube.com/watch?v=${id}`);
  };
  before(async () => {
    S = await open({ pages: PAGES, glossary: '' });
    t = await S.chrome.tab();
  });
  after(async () => S && S.close());

  for (const [lang, mark] of [['ko', '번역:'], ['es', '[es]'], ['ar', '[ar]']]) {
    test(`내 언어 ${lang}: 사람이 만든 영어 자막을 옮겨 때맞춰 띄운다`, T, async () => {
      const n = S.fake.mt.length;
      await go(lang, 'engHumanSub');
      const a = await shown('library closes at nine', `${lang} 첫 줄`);
      assert.ok(a.startsWith(mark), a);
      const b = await shown('return the books before then', `${lang} 둘째 줄`);
      assert.ok(b.startsWith(mark), b);
      const asked = S.fake.mt.slice(n).filter((m) => /librar|books/.test(m.q));
      assert.ok(asked.length && asked.every((m) => m.tl.startsWith(lang)), JSON.stringify(asked));
      assert.ok(!asked.some((m) => /closes nine|return books/.test(m.q)), '자동 자막이 아니라 사람 자막을 옮긴다');
      assert.equal(await t.ev(`document.querySelector('.ytp-subtitles-button').getAttribute('aria-pressed')`), 'false', '유튜브 CC 는 원래대로 꺼 둔다');
    });
  }

  test('사람이 만든 내 언어 자막이 있으면 그대로 — 구글에 안 묻는다', T, async () => {
    const n = S.fake.mt.length;
    await go('es', 'spaHumanSub');
    assert.equal((await shown('biblioteca', '스페인어 자막')).trim(), 'La biblioteca cierra a las nueve.');
    assert.ok(!S.fake.mt.slice(n).some((m) => /librar|biblioteca/.test(m.q)), '옮기지 않는다');
  });

  test('내 언어로 말하는 영상에는 자막을 덧붙이지 않는다', T, async () => {
    const n = S.fake.hits.length;
    await go('es', 'spokenSpani');
    await t.until(`!!document.querySelector('.lzk-dub-btn')`, 10000, '우리 단추');
    await sleep(6000);
    assert.equal(await t.ev(`(() => { const e = document.querySelector('.lzk-dubsub'); return e && !e.hidden ? e.textContent : ''; })()`), '');
    assert.deepEqual(S.fake.hits.slice(n).filter((h) => h.includes('/api/timedtext')), [], '자막 파일을 부르지 않는다');
  });
});
