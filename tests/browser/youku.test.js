// 유쿠(youku.tv) 자막(1.38.x) — 사용자(2026-12-07): 유쿠에는 한국어·외국어 자막이 있는 영상이 많다, 유쿠에서도 쓰게.
// 가짜 www.youku.tv 페이지: 진짜 플레이어처럼 재생 정보를 JSONP(acs.youku.tv …ups.appinfo.get…callback=mtopjsonpN)로 받고,
// 고른 자막 파일(sub.ykimg.com …ass)을 fetch 로 받는다(화면에 그리지는 않는다). 다음 화는 주소만 바꾸는 SPA(pushState).
// 영상은 canvas 를 흘려 보내는 <video>(파일 없이 재생 중). 확장의 yk-main.js(페이지 쪽)가 자막 목록을 넘기면 content.js 가
//  - 사람이 만든 한국어 자막이 없고 유쿠 AI 한국어(auto_translation)만 있으면 → 중국어 원문을 옮겨 띄운다(AI 파일은 안 받는다)
//  - 사람이 만든 한국어 자막이 있으면 → 그대로(구글에 안 묻는다)
//  - 유쿠 플레이어가 그 한국어 자막을 이미 띄우고 있으면 → 겹쳐 띄우지 않는다
'use strict';
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { open } = require('./lib/session');
const { sleep } = require('./lib/chrome');

const T = { timeout: 60000 };

const ass = (lines) => `[Script Info]
ScriptType: v4.00+

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,20,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,1,0,2,10,10,10,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${lines.map(([a, b, t]) => `Dialogue: 0,${a},${b},Default,,0,0,0,,${t}`).join('\n')}
`;

// 영상 id → 자막 목록(유쿠 재생 정보의 data.data.subtitle 꼴)
const SUBS = {
  'XTEST1==': [
    { subtitle_lang: 'default', subtitle_info_code: ['chs'], subtitle_info: ['中文'], url: 'http://sub.ykimg.com/0400/ep1-chs.ass' },
    { subtitle_lang: 'en', subtitle_info_code: ['en'], subtitle_info: ['English'], url: 'http://sub.ykimg.com/0400/ep1-en.ass' },
    { subtitle_lang: 'kr', subtitle_info_code: ['kr'], subtitle_info: ['한국어 Auto-translation'], url: 'http://sub.ykimg.com/0400/ep1-kr.ass', auto_translation: true },
  ],
  'XTEST2==': [
    { subtitle_lang: 'default', subtitle_info_code: ['chs'], subtitle_info: ['中文'], url: 'http://sub.ykimg.com/0400/ep2-chs.ass' },
    { subtitle_lang: 'kr', subtitle_info_code: ['kr'], subtitle_info: ['한국어'], url: 'http://sub.ykimg.com/0400/ep2-kr.ass' },
  ],
};
const FILES = {
  '/0400/ep1-chs.ass': ass([['0:00:00.20', '0:05:00.00', '{\\an8}我们走吧\\N天快黑了']]),
  '/0400/ep1-en.ass': ass([['0:00:00.20', '0:05:00.00', "Let's go."]]),
  '/0400/ep1-kr.ass': ass([['0:00:00.20', '0:05:00.00', '유쿠가 기계로 옮긴 줄']]),
  '/0400/ep2-chs.ass': ass([['0:00:00.20', '0:05:00.00', '你好']]),
  '/0400/ep2-kr.ass': ass([['0:00:00.20', '0:05:00.00', '사람이 옮긴 둘째 화 한국어 줄']]),
};

// 가짜 유쿠 재생 화면. window.ykPlay(vid, lang) = 재생 정보 받기 → 그 언어 자막 파일 받기(플레이어가 띄우는 자막).
const page = () => `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>优酷</title></head>
<body style="margin:0;background:#111"><div id="player" style="position:relative;width:960px;height:540px;margin:20px">
<video id="v" muted playsinline style="width:960px;height:540px;background:#000"></video></div>
<script>
let n = 0;
const c = document.createElement('canvas'); c.width = 320; c.height = 180; const g = c.getContext('2d');
setInterval(() => { g.fillStyle = 'hsl(' + ((Date.now() / 20) % 360) + ',50%,30%)'; g.fillRect(0, 0, 320, 180); }, 50);
const v = document.getElementById('v'); v.srcObject = c.captureStream(15);
window.ykPlay = (vid, lang) => new Promise((resolve) => {
  const cb = 'mtopjsonp' + (++n);
  window[cb] = (d) => {
    const subs = d.data.data.subtitle;
    const s = subs.find((x) => x.subtitle_lang === lang) || subs[0];
    fetch(s.url.replace('http:', 'https:')).then((r) => r.text()).then((t) => { window.__playerSub = t; resolve(1); });
  };
  const sc = document.createElement('script');
  sc.src = 'https://acs.youku.tv/h5/mtop.youku.play.ups.appinfo.get/1.1/?jsv=2.7.0&type=jsonp&callback=' + cb + '&data=' + encodeURIComponent(JSON.stringify({ vid }));
  document.head.appendChild(sc);
});
</script></body></html>`;

const PAGES = {
  'www.youku.tv': () => page(),
  'acs.youku.tv': (u) => {
    const cb = u.searchParams.get('callback');
    const { vid } = JSON.parse(u.searchParams.get('data') || '{}');
    const answer = { api: 'mtop.youku.play.ups.appinfo.get', ret: ['SUCCESS::调用成功'], data: { data: { video: { encodeid: vid, title: `시험 ${vid}` }, subtitle: SUBS[vid] || [] } } };
    return { type: 'application/javascript; charset=utf-8', body: `${cb}(${JSON.stringify(answer)})` };
  },
  'sub.ykimg.com': (u) => (FILES[u.pathname] ? { type: 'text/plain; charset=utf-8', body: FILES[u.pathname] } : { code: 404, type: 'text/plain', body: 'no' }),
};

describe('유쿠 자막', () => {
  let S;
  let t;
  const subText = () => t.ev(`(() => { const e = document.querySelector('.lzk-dubsub'); return e && !e.hidden ? e.textContent : ''; })()`);
  before(async () => {
    S = await open({ pages: PAGES, glossary: '' });
    await S.setMyLang('ko');
    t = await S.chrome.tab();
  });
  after(async () => S && S.close());

  test('사람 한국어 자막이 없으면(유쿠 AI 한국어뿐) 중국어 원문을 옮겨 띄운다', T, async () => {
    await t.go('https://www.youku.tv/v/v_show/id_XTEST1==.html?spm=a');
    await t.ev(`ykPlay('XTEST1==', 'default')`);
    await t.ev(`document.getElementById('v').play().then(() => 1)`);
    const shown = await t.until(`(() => { const e = document.querySelector('.lzk-dubsub'); return e && !e.hidden && e.textContent; })()`, 20000, '우리 자막');
    assert.match(shown, /번역:/, '구글(가짜)로 옮긴 줄');
    assert.match(shown, /我们走吧|我們走吧|走吧/, '원문은 중국어 줄');
    assert.ok(S.fake.mt.some((m) => /走吧/.test(m.q) && m.tl.startsWith('ko')), '중국어 원문을 한국어로 물었다');
    const ours = S.fake.hits.filter((h) => h.startsWith('sub.ykimg.com'));
    assert.ok(ours.includes('sub.ykimg.com/0400/ep1-chs.ass'));
    assert.ok(!ours.includes('sub.ykimg.com/0400/ep1-kr.ass'), '유쿠 AI 한국어 파일은 받지 않는다');
    // 유쿠가 자막을 띄우는 동안 우리 자막은 그 위(영상 높이의 78% 위쪽)
    const pos = await t.ev(`(() => { const s = document.querySelector('.lzk-dubsub').getBoundingClientRect(); const v = document.getElementById('v').getBoundingClientRect(); return (s.bottom - v.top) / v.height; })()`);
    assert.ok(pos <= 0.8, `우리 자막 아래 끝 ${pos.toFixed(2)} — 유쿠 자막(80~86%) 위`);
  });

  test('다음 화(주소만 바뀜)에 사람 한국어 자막이 있으면 그대로 — 구글에 안 묻는다', T, async () => {
    const before = S.fake.mt.length;
    await t.ev(`history.pushState({}, '', '/v/v_show/id_XTEST2==.html'); 1`);
    await t.ev(`ykPlay('XTEST2==', 'default')`);
    const shown = await t.until(`(() => { const e = document.querySelector('.lzk-dubsub'); return e && !e.hidden && e.textContent.includes('둘째 화') && e.textContent; })()`, 20000, '둘째 화 한국어');
    assert.equal(shown.trim(), '사람이 옮긴 둘째 화 한국어 줄');
    assert.ok(!S.fake.mt.slice(before).some((m) => /둘째 화|你好/.test(m.q)), '이 화는 옮기지 않는다');
  });

  test('유쿠 플레이어가 그 한국어 자막을 이미 띄우면 겹쳐 띄우지 않는다', T, async () => {
    await t.ev(`ykPlay('XTEST2==', 'kr')`); // 사용자가 유쿠 자막을 한국어로 바꿈
    await t.until(`(() => { const e = document.querySelector('.lzk-dubsub'); return !e || e.hidden; })()`, 10000, '우리 자막 내림');
    await sleep(1500);
    assert.equal(await subText(), '', '다시 켜지 않는다');
  });

  test('확장 오류 없음', async () => {
    assert.deepEqual(t.errors(), []);
  });
});
