// 화면에 박힌 자막 영상을 2초 늦춰 보여 주기(2026-12-07) — 사용자: 박힌 자막은 화면에 떠야 알 수 있어 번역이 늘 늦고, 짧은 한
// 글자 줄은 읽기도 전에 사라진다 → 영상(그림·소리)을 2초 늦게 보여 주고 그동안 읽고 옮겨, 원래 자막과 같은 순간에 띄우고 내린다.
// 가짜 드라마 페이지(drama.example.com): canvas 로 그린 영상(배경 색이 시간 따라 돈다 — 그림이 몇 초 전 것인지 색으로 잰다)에
// 중국어 자막을 박아 넣는다(0.4초짜리 '走' 포함). 번역 도우미는 lib/fake-helper.js(그림을 자를 때 그리던 줄을 '읽는다').
'use strict';
const fs = require('fs');
const path = require('path');
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { open } = require('./lib/session');
const { sleep } = require('./lib/chrome');

const T = { timeout: 90000 };
const D = 2000; // config 기본 hsDelayMs

// [시작 ms, 끝 ms, 줄, 흔들림?] — 재생 단추를 누른 때부터. 흔들림 1 = 글자 오른쪽에 밝은 무늬가 붙었다 떨어졌다 한다(움직이는 배경)
const LINES = [
  [1000, 3000, '我们得赶快离开这里'],
  [3400, 3800, '走'],
  [4200, 6200, '天快黑了，快回家吧'],
  [6600, 8600, '你们先走，我来断后'],
  [9000, 11000, '明天见，路上小心'],
];

const pageOf = (lines) => () => `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>测试剧 第1集</title></head>
<body style="margin:0;background:#222"><div id="player" style="position:relative;width:960px;height:540px;margin:20px">
<video id="v" muted playsinline style="width:960px;height:540px;background:#000;display:block"></video></div>
<button id="go" style="font-size:20px;margin:20px">play</button>
<script>
const LINES = ${JSON.stringify(lines)};
const VW = 1280, VH = 720;
const c = document.createElement('canvas'); c.width = VW; c.height = VH; const g = c.getContext('2d');
let t0 = 0, cur = null;
window.__log = [];
// 배경 색(hue) = 지난 시간 / 20 — 2초면 100도
window.hueAt = (t) => (t / 20) % 360;
function frame() {
  const t = t0 ? performance.now() - t0 : 0;
  g.fillStyle = 'hsl(' + hueAt(t) + ',60%,40%)'; g.fillRect(0, 0, VW, VH);
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(140, 120, 360, 220); g.fillRect(760, 200, 300, 160);
  const L = t0 ? LINES.find(([a, b]) => t >= a && t < b) : null;
  const text = L ? L[2] : '';
  if (text) {
    g.font = 'bold 40px "Microsoft YaHei", "Segoe UI", sans-serif'; g.textAlign = 'center';
    g.lineWidth = 6; g.strokeStyle = '#000'; g.strokeText(text, VW / 2, VH * 0.9); g.fillStyle = '#fff'; g.fillText(text, VW / 2, VH * 0.9);
    const n = L[3] ? [0, 2, 1, 3][Math.floor(t / 110) % 4] : 0;
    if (n) { g.textAlign = 'left'; const x = VW / 2 + g.measureText(text).width / 2 + 4; g.strokeText('川'.repeat(n), x, VH * 0.9); g.fillText('川'.repeat(n), x, VH * 0.9); }
  }
  if (text !== cur) { cur = text; document.documentElement.setAttribute('data-test-sub', text); if (t0) __log.push({ text, at: performance.now() - t0 }); }
}
setInterval(frame, 33); frame();
const v = document.getElementById('v'); v.srcObject = c.captureStream(30);
document.getElementById('go').onclick = () => { t0 = performance.now(); v.play(); };
// 같은 <video> 에 다른(회색) 영상을 넣는다 — 유튜브 첫 화면 미리보기가 칸 하나를 영상마다 돌려 쓰는 것처럼
window.swap = () => { const k = document.createElement('canvas'); k.width = 640; k.height = 360; const x = k.getContext('2d');
  setInterval(() => { x.fillStyle = '#777'; x.fillRect(0, 0, 640, 360); }, 33); v.srcObject = k.captureStream(30); return v.play(); };
// 우리 자막(.lzk-dubsub)이 바뀐 때
window.__ours = [];
const seen = () => { const e = document.querySelector('.lzk-dubsub'); const tx = e && !e.hidden ? e.textContent : ''; const last = __ours[__ours.length - 1];
  if ((last ? last.text : '') !== tx) __ours.push({ text: tx, at: t0 ? performance.now() - t0 : 0 }); };
new MutationObserver(seen).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden'] });
// 그림의 색(hue) 재기: 진짜 영상(지금)과 우리 canvas(늦춘 것)
window.hueOf = (el) => { const k = document.createElement('canvas'); k.width = 8; k.height = 8; const x = k.getContext('2d'); x.drawImage(el, 0, 0, 8, 8);
  const [r, gg, b] = x.getImageData(1, 1, 1, 1).data; const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b); if (mx === mn) return -1;
  let h = mx === r ? (gg - b) / (mx - mn) : mx === gg ? 2 + (b - r) / (mx - mn) : 4 + (r - gg) / (mx - mn); h *= 60; return (h + 360) % 360; };
</script></body></html>`;

const page = pageOf(LINES);

// 줄이 모두 지나갈 때까지 기다린다. 시험하는 기계가 몹시 바쁘면(GitHub 시험 컴퓨터 2026-12-11) 이 가짜 페이지가 제 줄(0.4초짜리
// '走')을 그리지도 못하고 넘어간다 — 그건 번역기 잘못이 아니니 처음부터 다시 튼다(세 번까지).
async function played(t, lines, url) {
  const last = Math.max(...lines.map((l) => l[1])) + 700;
  for (let k = 0; ; k++) {
    await t.until(`t0 > 0 && performance.now() - t0 > ${last}`, last + 20000, '자막 줄 모두 지나감');
    if ((await t.ev('__log.length')) >= lines.length * 2) return;
    assert.ok(k < 3, '시험 페이지가 제 자막 줄을 다 그리지 못했다(느린 기계)');
    await t.go(url);
    await t.click('#go');
  }
}

describe('화면 자막 영상 2초 늦춰 보여 주기', () => {
  let S;
  let t;
  before(async () => {
    S = await open({ pages: { 'drama.example.com': page }, glossary: '', prelude: path.join(__dirname, 'lib/fake-helper.js') });
    await S.setMyLang('ko');
    // 원격 설정(config.json — 중국어 바꿀 말 走→走吧 등)을 미리 넣어 둔다: 새 프로필의 첫 페이지는 받기 전 기본값으로 돈다
    await S.setStore({ 'gm:remoteConfig': { text: fs.readFileSync(path.join(__dirname, '../../config.json'), 'utf8'), at: Date.now() } });
    t = await S.chrome.tab();
    await t.go('https://drama.example.com/ep1');
    await t.click('#go'); // 누름 = 사용자 동작(소리 길을 열 수 있다)
  });
  after(async () => S && S.close());

  test('늦추기가 켜지고, 덮은 그림은 진짜 영상보다 2초 늦다', T, async () => {
    await t.until(`document.querySelector('canvas.lzk-vdelay')`, 15000, '늦춘 그림(canvas)');
    await sleep(3000); // 2초를 모은 뒤
    const box = await t.ev(`(() => { const a = document.getElementById('v').getBoundingClientRect(); const b = document.querySelector('canvas.lzk-vdelay').getBoundingClientRect();
      return [a.left - b.left, a.top - b.top, a.width - b.width, a.height - b.height].map((x) => Math.round(x)); })()`);
    assert.deepEqual(box, [0, 0, 0, 0], '영상과 같은 자리·크기');
    // 색 차이 = 늦은 시간 / 20 (도)
    const diffs = [];
    for (let i = 0; i < 5; i++) {
      diffs.push(await t.ev(`(() => { const a = hueOf(document.getElementById('v')); const b = hueOf(document.querySelector('canvas.lzk-vdelay')); return (a - b + 360) % 360; })()`));
      await sleep(150);
    }
    const lag = diffs.sort((x, y) => x - y)[2] * 20;
    assert.ok(Math.abs(lag - D) < 250, `그림이 ${lag} ms 늦다(기대 ${D})`);
  });

  test('자막이 원래 줄과 같은 순간(늦춘 화면 기준)에 뜨고 내리며, 0.4초짜리 한 글자 줄도 띄운다', T, async () => {
    await played(t, LINES, 'https://drama.example.com/ep1');
    await sleep(D + 2500); // 늦춘 화면이 마지막 줄까지 보여 줄 때까지
    const log = await t.ev('__log');
    const ours = await t.ev('__ours');
    const appear = (text) => log.find((x) => x.text === text);
    const gone = (text) => log[log.findIndex((x) => x.text === text) + 1];
    const oursOn = (needle) => ours.find((x) => x.text.includes(needle));
    const report = JSON.stringify({ log, ours });
    // 늦추기가 켜진 뒤의 줄(첫 줄은 그 줄을 읽고 나서 늦추기를 켠다)
    for (const [src, needle] of [['天快黑了，快回家吧', '天快黑了'], ['你们先走，我来断后', '掩护撤退'], ['明天见，路上小心', '明天见']]) {
      const a = appear(src);
      const o = oursOn(needle);
      assert.ok(a && o, `${src}: 원래 줄·우리 자막 ${report}`);
      const d = o.at - a.at;
      assert.ok(Math.abs(d - D) < 350, `${src}: 우리 자막이 원래 줄보다 ${Math.round(d)} ms 뒤(기대 ${D}) ${report}`);
      const off = ours[ours.indexOf(o) + 1];
      const g = gone(src);
      assert.ok(off && g, `${src}: 내림 ${report}`);
      assert.ok(Math.abs(off.at - g.at - D) < 400, `${src}: 우리 자막을 원래 줄이 사라진 뒤 ${Math.round(off.at - g.at)} ms 에 내림(기대 ${D}) ${report}`);
    }
    // 0.4초 '走' — 앞뒤 줄 사이에 따로 떴다(구글이 '걷다' 로 옮기지 않게 '走吧' 로 바꿔 옮긴 것)
    const walk = oursOn('走吧');
    assert.ok(walk, `'走' 줄을 띄웠다 ${report}`);
    assert.ok(Math.abs(walk.at - appear('走').at - D) < 350, `'走' 가 제때 ${Math.round(walk.at - appear('走').at)} ms ${report}`);
    // 한두 글자 줄도 찾느라 글자 읽기(도우미)를 마구 부르지 않는다: 줄 5개에 5번(2026-12-07 잼), 넉넉히 10번까지
    const ocr = Number(await t.ev(`document.documentElement.getAttribute('data-test-ocr')`));
    assert.ok(ocr <= 10, `글자 읽기 ${ocr}번`);
  });

  test('멈추면 늦춘 그림도 그 자리에서 멈춘다(2초 더 흘러가지 않는다)', T, async () => {
    await t.ev(`document.getElementById('v').pause(); 1`);
    await sleep(300);
    const a = await t.ev(`hueOf(document.querySelector('canvas.lzk-vdelay'))`);
    await sleep(1200);
    const b = await t.ev(`hueOf(document.querySelector('canvas.lzk-vdelay'))`);
    assert.ok(Math.abs(a - b) < 3, `멈춘 동안 그림이 바뀜 ${a} → ${b}`);
    await t.ev(`document.getElementById('v').play().then(() => 1)`);
    await sleep(800);
    const c = await t.ev(`hueOf(document.querySelector('canvas.lzk-vdelay'))`);
    assert.ok(Math.abs(c - b) > 3, '다시 틀면 이어서 움직인다');
  });

  // 2026-12-12 사용자: 유튜브 첫 화면에서 다음 영상에 마우스를 올리면 앞 영상이 1~2초 먼저 나온 뒤 제 화면 — 미리보기 칸
  // 하나(<video> 하나)를 돌려 쓰는데 늦춘 화면이 모아 둔 앞 영상 2초를 그 위에 그렸다.
  test('같은 영상 칸에 다른 영상이 들어오면 앞 영상 그림을 그리지 않는다', T, async () => {
    assert.ok(await t.ev(`!!document.querySelector('canvas.lzk-vdelay')`), '늦추는 중');
    await t.ev(`swap().then(() => 1)`);
    const seen = [];
    for (let i = 0; i < 12; i++) {
      await sleep(150);
      seen.push(await t.ev(`(() => { const c = document.querySelector('canvas.lzk-vdelay'); return c ? Math.round(hueOf(c)) : 'none'; })()`));
    }
    assert.ok(seen.every((x) => x === 'none' || x === -1), `앞 영상 그림이 남음 ${seen}`);
  });

  // 2026-12-15 사용자: 쉬다가 처음 튼 박힌 자막 영상은 앞부분 번역이 안 나오고, 두 번째부터 나온다 — 도우미가 닫아 둔 글자
  // 인식기를 첫 자막이 보인 뒤에야 깨웠다. 영상이 시작되면 지난번 읽은 언어로 미리 깨운다.
  test('박힌 자막을 읽은 적 있으면 다음 영상은 첫 자막을 읽기 전에 글자 읽기를 깨운다', T, async () => {
    const langs = await S.getStore('gm:hsLangs');
    assert.ok(Array.isArray(langs) && langs.includes('zh-CN'), `읽은 언어를 적어 둔다 ${JSON.stringify(langs)}`);
    await t.go('https://drama.example.com/ep1-next');
    await t.click('#go');
    await t.until(`document.documentElement.getAttribute('data-test-warm')`, 8000, '미리 깨우기');
    assert.equal(await t.ev(`document.documentElement.getAttribute('data-test-warm')`), `${langs.slice(0, 4).join(',')}|0`, '자막을 하나도 읽기 전에');
  });

  test('확장 오류 없음', async () => {
    assert.deepEqual(t.errors(), []);
  });
});

// 2026-12-08 사용자: 박힌 말 번역이 영상 첫머리에서만 가끔 안 됨. 늦추기를 외국어 자막을 두 줄 읽은 뒤(hs.on) 켜서, 그 전에
// 지나간 첫 짧은 줄(두 글자 — 한 줄만으로는 자막이라고 믿지 않는다)은 번역을 못 띄웠다 → 자막 같은 줄이 처음 보이면 바로 늦춘다.
const FIRST = [
  [800, 2000, '老板'],
  [2400, 4400, '你这是打算去哪儿'],
  [4800, 6800, '我们明天再说吧'],
];

describe('영상 첫머리의 짧은 줄도 띄운다', () => {
  let S;
  let t;
  before(async () => {
    S = await open({ pages: { 'drama.example.com': pageOf(FIRST) }, glossary: '', prelude: path.join(__dirname, 'lib/fake-helper.js') });
    await S.setMyLang('ko');
    await S.setStore({ 'gm:remoteConfig': { text: fs.readFileSync(path.join(__dirname, '../../config.json'), 'utf8'), at: Date.now() } });
    t = await S.chrome.tab();
    await t.go('https://drama.example.com/ep2');
    await t.click('#go');
  });
  after(async () => S && S.close());

  test("첫 줄 '老板' 의 번역이 늦춘 화면에서 그 줄이 보이는 동안 뜨고, 그 줄이 사라질 때 내린다", T, async () => {
    await played(t, FIRST, 'https://drama.example.com/ep2');
    await sleep(D + 1500);
    const log = await t.ev('__log');
    const ours = await t.ev('__ours');
    const report = JSON.stringify({ log, ours });
    assert.equal(await t.ev(`document.documentElement.getAttribute('data-test-warm')`), null, '박힌 자막을 본 적 없는 사람에게는 미리 깨우지 않는다');
    const on = ours.find((x) => x.text.includes('老板'));
    assert.ok(on, `'老板' 번역을 띄웠다 ${report}`);
    const gone = log[log.findIndex((x) => x.text === '老板') + 1];
    assert.ok(on.at < gone.at + D - 200, `늦춘 화면에서 줄이 사라지기 전에 떴다(${Math.round(on.at)} < ${Math.round(gone.at + D)}) ${report}`);
    const off = ours[ours.indexOf(on) + 1];
    // 원래 줄이 사라진 순간(늦춘 화면)에 내린다 — 다만 짧은 줄은 읽을 시간(1.2초 + 글자 수 × 0.06초)까지는 둔다
    const keep = Math.min(3000, 1200 + 60 * on.text.length);
    const first = log.find((x) => x.text === '老板').at;
    const want = Math.max(gone.at, first + keep) + D;
    assert.ok(off && off.at > gone.at + D - 400 && off.at < want + 400, `'老板' 을 ${off && Math.round(off.at)} 에 내림(기대 ${Math.round(gone.at + D)}~${Math.round(want)}) ${report}`);
    assert.ok(ours.some((x) => x.text.includes('你这是打算去哪儿')), `둘째 줄 ${report}`);
  });

  test('확장 오류 없음', async () => {
    assert.deepEqual(t.errors(), []);
  });
});

// 2026-12-15 유튜브 LGHbsz3A-gU: 첫 대사('你們是什么人', 0.6초)가 늦추기를 켜는 사이에 사라져, 멈춘 첫 그림에 2초나 보이는데도
// 번역이 안 떴다 — 줄 목록에는 다음에 볼 때(0.25초 뒤) 적었기 때문.
const BLINK = [
  [900, 1480, '你们到底是什么人'],
  [2300, 4300, '你这是打算去哪儿'],
  [4700, 6700, '我们明天再说吧'],
];
describe('늦추기를 켜는 사이에 사라진 첫 줄도 띄운다', () => {
  let S;
  let t;
  before(async () => {
    S = await open({ pages: { 'drama.example.com': pageOf(BLINK) }, glossary: '', prelude: path.join(__dirname, 'lib/fake-helper.js') });
    await S.setMyLang('ko');
    await S.setStore({ 'gm:remoteConfig': { text: fs.readFileSync(path.join(__dirname, '../../config.json'), 'utf8'), at: Date.now() } });
    t = await S.chrome.tab();
    await t.go('https://drama.example.com/ep5');
    await t.click('#go');
  });
  after(async () => S && S.close());

  test('첫 줄 번역이 멈춘 그림 위에 뜨고, 둘째 줄이 보이기 전에 내린다', T, async () => {
    await played(t, BLINK, 'https://drama.example.com/ep5');
    await sleep(D + 1000);
    const ours = await t.ev('__ours');
    const log = await t.ev('__log');
    const report = JSON.stringify({ log, ours });
    const on = ours.find((x) => x.text.includes(BLINK[0][2]));
    assert.ok(on, `첫 줄 번역을 띄웠다 ${report}`);
    const second = log.find((x) => x.text === BLINK[1][2]).at + D;
    assert.ok(on.at < second - 500, `첫 줄이 늦지 않게(${Math.round(on.at)}) ${report}`);
    const off = ours[ours.indexOf(on) + 1];
    assert.ok(off && off.at < second + 300, `둘째 줄이 보일 때는 내렸다 ${report}`);
    assert.ok(ours.some((x) => x.text.includes(BLINK[1][2])) && ours.some((x) => x.text.includes(BLINK[2][2])), `뒤의 줄들 ${report}`);
  });

  test('확장 오류 없음', async () => {
    assert.deepEqual(t.errors(), []);
  });
});

// 같은 영상에서: 뒤 배경이 움직여 첫 대사의 상자가 볼 때마다 폭이 달랐다(150 → 167 → 189). 똑같은 상자가 두 번 이어 보여야 읽기
// 시작해서 첫 한두 줄(1~3초)을 다섯 번에 네 번 놓쳤다 — 거의 같은 자리면 읽어 보고, 글로 읽히면 그때 늦춘다.
const WOBBLE = [
  [900, 2300, '你们到底是什么人', 1],
  [2700, 4300, '你这是打算去哪儿', 1],
  [4700, 6700, '我们明天再说吧'],
];
describe('배경이 움직여 상자가 흔들리는 첫 줄도 띄운다', () => {
  let S;
  let t;
  before(async () => {
    S = await open({ pages: { 'drama.example.com': pageOf(WOBBLE) }, glossary: '', prelude: path.join(__dirname, 'lib/fake-helper.js') });
    await S.setMyLang('ko');
    await S.setStore({ 'gm:remoteConfig': { text: fs.readFileSync(path.join(__dirname, '../../config.json'), 'utf8'), at: Date.now() } });
    t = await S.chrome.tab();
    await t.go('https://drama.example.com/ep6');
    await t.click('#go');
  });
  after(async () => S && S.close());

  test('첫 줄과 둘째 줄 번역이 그 줄이 보이는 동안 뜬다', T, async () => {
    await played(t, WOBBLE, 'https://drama.example.com/ep6');
    await sleep(D + 1000);
    const ours = await t.ev('__ours');
    const log = await t.ev('__log');
    const report = JSON.stringify({ log, ours, ocr: await t.ev(`document.documentElement.getAttribute('data-test-ocr')`) });
    for (const [, , src] of WOBBLE) {
      const g = log[log.findIndex((x) => x.text === src) + 1];
      const o = ours.find((x) => x.text.includes(src));
      assert.ok(o && o.at < g.at + D, `${src}: 늦춘 화면에서 사라지기 전에 떴다 ${report}`);
    }
  });

  test('확장 오류 없음', async () => {
    assert.deepEqual(t.errors(), []);
  });
});

// 자막이 아닌 무늬(글로 읽히지 않는 것)만 있는 영상 — 늦추지 않고, 글자 읽기를 쉬지 않고 부르지도 않는다.
const NOISE = [[500, 14000, '川川三川三川川', 1]];
describe('글로 읽히지 않는 흔들리는 무늬', () => {
  let S;
  let t;
  let tmp;
  before(async () => {
    tmp = fs.mkdtempSync(path.join(fs.realpathSync.native(require('os').tmpdir()), 'lzk-noise-'));
    const pre = path.join(tmp, 'prelude.js');
    const src = fs.readFileSync(path.join(__dirname, 'lib/fake-helper.js'), 'utf8');
    const blind = src.replace("return reply(text ? {", "return reply(text && !/川/.test(text) ? {");
    assert.notEqual(blind, src);
    fs.writeFileSync(pre, blind);
    S = await open({ pages: { 'drama.example.com': pageOf(NOISE) }, glossary: '', prelude: pre });
    await S.setMyLang('ko');
    await S.setStore({ 'gm:remoteConfig': { text: fs.readFileSync(path.join(__dirname, '../../config.json'), 'utf8'), at: Date.now() } });
    t = await S.chrome.tab();
    await t.go('https://drama.example.com/ep7');
    await t.click('#go');
  });
  after(async () => {
    if (S) await S.close();
    if (tmp) fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); // 크롬이 프로필을 늦게 놓는다
  });

  test('글자 읽기를 드문드문만 부른다', T, async () => {
    await t.until('t0 > 0 && performance.now() - t0 > 13500', 40000, '무늬 13초');
    const ocr = Number(await t.ev(`document.documentElement.getAttribute('data-test-ocr')`));
    assert.ok(ocr >= 1 && ocr <= 14, `13초에 글자 읽기 ${ocr}번`);
    assert.deepEqual(await t.ev('__ours'), [], '아무것도 띄우지 않는다');
  });

  test('확장 오류 없음', async () => {
    assert.deepEqual(t.errors(), []);
  });
});

// 2026-12-10 사용자(유쿠 疾风劲草 3배속): 번역이 빠지는 줄이 많다. 한 줄을 '글자 읽기 → 번역'까지 다 끝내야 다음 줄을 읽어서,
// 대사가 쉬지 않고 이어지고 번역이 느리면(구글 0.3~3초) 줄이 밀려 2초를 다 쓰고 — 늦게 읽은 줄은 화면이 지나가 버려졌다.
// 대사 8줄을 0.9초씩 잇달아, 구글 답은 줄마다 0.15초·1.5초로 섞어: 줄마다 읽기가 끝나면 다음 줄을 바로 읽고 번역은 따로
// 기다려야 모두 제때 뜨고, 뒤 줄 번역이 먼저 와도 줄마다 제 번역이 붙어야 한다(처음 고친 판은 앞 줄 칸에 뒤 줄 번역을 붙였다).
const RUSH = [
  [1000, 1900, '你昨天晚上去哪儿了'],
  [2000, 2900, '我一直在公司加班'],
  [3000, 3900, '别骗我了我都知道'],
  [4000, 4900, '你听我解释好不好'],
  [5000, 5900, '我不想再听你说话'],
  [6000, 6900, '那我们明天再谈吧'],
  [7000, 7900, '明天我要去出差了'],
  [8000, 8900, '路上注意安全啊'],
];

describe('대사가 쉬지 않고 이어지고 번역이 느려도 줄을 빠뜨리지 않는다', () => {
  let S;
  let t;
  before(async () => {
    S = await open({ pages: { 'drama.example.com': pageOf(RUSH) }, glossary: '', prelude: path.join(__dirname, 'lib/fake-helper.js') });
    await S.setMyLang('ko');
    await S.setStore({ 'gm:remoteConfig': { text: fs.readFileSync(path.join(__dirname, '../../config.json'), 'utf8'), at: Date.now() } });
    // 구글 답: 둘째·넷째·여섯째 줄은 1.5초, 나머지는 0.15초 — 뒤 줄 번역이 앞 줄보다 먼저 온다(줄마다 제 번역이 붙어야 한다)
    const SLOW = new Set([RUSH[1][2], RUSH[3][2], RUSH[5][2]]);
    S.fake.opts.mtDelay = (q) => (SLOW.has(q) ? 1500 : 150);
    t = await S.chrome.tab();
    await t.go('https://drama.example.com/ep3');
    await t.click('#go');
  });
  after(async () => {
    if (S) S.fake.opts.mtDelay = 0;
    return S && S.close();
  });

  test('8줄 모두(첫 줄 빼고 — 늦추기를 켜는 줄) 원래 줄이 보이는 동안 뜬다', T, async () => {
    await played(t, RUSH, 'https://drama.example.com/ep3');
    await sleep(D + 2500);
    const log = await t.ev('__log');
    const ours = await t.ev('__ours');
    const report = JSON.stringify({ log, ours });
    const missed = [];
    for (const [, , src] of RUSH.slice(1)) {
      const a = log.find((x) => x.text === src);
      const g = log[log.indexOf(a) + 1];
      const o = ours.find((x) => x.text.includes(src));
      // 늦춘 화면에서 그 줄이 보이는 동안(나타난 때 + 2초 ~ 사라진 때 + 2초) 떴다
      if (!a || !g || !o || o.at < a.at + D - 350 || o.at > g.at + D) missed.push(`${src} ${o ? Math.round(o.at - a.at - D) + 'ms' : '안 뜸'}`);
    }
    assert.deepEqual(missed, [], report);
  });

  test('확장 오류 없음', async () => {
    assert.deepEqual(t.errors(), []);
  });
});

// 2026-12-15 사용자: 쉬다가 처음 튼 영상은 첫 번역이 늦고, 그동안 지나간 줄도 빠진다. 늦추기(canvas)를 켜기 전에는 번역이 끝나야
// 다음 줄을 읽었다. 늦추기를 아예 못 켜는 영상으로 꾸며(createImageBitmap 실패 → 실시간으로만), 첫 줄 번역을 3초 늦춘다:
// 그동안 나온 둘째·셋째 줄을 제때 읽어 띄우고, 같은 줄을 두 번 읽지 않으며, 뒤늦게 온 첫 줄 번역이 지금 줄을 덮지 않아야 한다.
const EARLY = [
  ...LINES, // 늦추기를 켰다가 거두는 동안 지나간다
  [13000, 14500, '你昨天晚上去哪儿了'],
  [14700, 16200, '我一直在公司加班'],
  [16400, 17900, '别骗我了我都知道'],
  [18100, 19600, '你听我解释好不好'],
];
describe('늦추기 없이 볼 때도 번역을 기다리는 동안 다음 줄을 읽는다', () => {
  let S;
  let t;
  let tmp;
  before(async () => {
    tmp = fs.mkdtempSync(path.join(fs.realpathSync.native(require('os').tmpdir()), 'lzk-early-'));
    const pre = path.join(tmp, 'prelude.js');
    fs.writeFileSync(pre, `${fs.readFileSync(path.join(__dirname, 'lib/fake-helper.js'), 'utf8')}\ncreateImageBitmap = () => Promise.reject(new Error('시험: 그림 모으기 실패'));\n`);
    S = await open({ pages: { 'drama.example.com': pageOf(EARLY) }, glossary: '', prelude: pre });
    await S.setMyLang('ko');
    await S.setStore({ 'gm:remoteConfig': { text: fs.readFileSync(path.join(__dirname, '../../config.json'), 'utf8'), at: Date.now() } });
    S.fake.opts.mtDelay = (q) => (q === EARLY[5][2] ? 3000 : 150);
    t = await S.chrome.tab();
    await t.go('https://drama.example.com/ep4');
    await t.click('#go');
  });
  after(async () => {
    if (S) {
      S.fake.opts.mtDelay = 0;
      await S.close();
    }
    if (tmp) fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); // 크롬이 프로필을 늦게 놓는다
  });

  test('느린 줄 뒤의 줄들이 제때 뜨고, 늦게 온 번역이 덮지 않는다', T, async () => {
    await t.until(`t0 > 0 && performance.now() - t0 > 12500`, 30000, '늦추기를 거둔 뒤');
    assert.equal(await t.ev(`!!document.querySelector('canvas.lzk-vdelay')`), false, '늦추기 없음');
    const ocr0 = Number(await t.ev(`document.documentElement.getAttribute('data-test-ocr')`));
    await t.until(`performance.now() - t0 > 20500`, 30000, '줄 모두 지나감');
    const ocr = Number(await t.ev(`document.documentElement.getAttribute('data-test-ocr')`)) - ocr0;
    const ours = (await t.ev('__ours')).filter((x) => x.at > 12500);
    const log = (await t.ev('__log')).filter((x) => x.at > 12500);
    const report = JSON.stringify({ log, ours, ocr });
    for (const [, , src] of EARLY.slice(6)) {
      const a = log.find((x) => x.text === src);
      const g = log[log.indexOf(a) + 1];
      const o = ours.find((x) => x.text.includes(src));
      assert.ok(a && g && o && o.at < g.at, `${src}: 그 줄이 보이는 동안 떴다 ${report}`);
    }
    const first = ours.find((x) => x.text.includes(EARLY[5][2]));
    assert.ok(!first, `3초 늦은 첫 줄 번역이 뒤 줄을 덮지 않는다 ${report}`);
    assert.ok(ocr <= 6, `네 줄에 글자 읽기 ${ocr}번 — 번역을 기다리는 줄을 다시 읽지 않는다 ${report}`);
  });

  test('확장 오류 없음', async () => {
    assert.deepEqual(t.errors(), []);
  });
});

// 늦춘 화면이 그림을 못 받을 때(2026-12-08 — 사용자: 원격 데스크톱에서 유쿠 몇 영상이 검은 화면만). 우리 canvas 가 원래 영상을
// 덮으니 그림 모으기가 안 되면 검은 화면이 남는다 → 늦추기를 거두고(canvas 없앰) 원래 영상 + 실시간 번역으로 이어 간다.
//   reject: createImageBitmap 이 늘 실패 / black: 늘 까만(빈) 그림을 준다
const LONG = [
  ...LINES,
  [12000, 14000, '我们明天再说吧'],
  [15000, 17000, '你这是打算去哪儿'],
  [18000, 20000, '天快黑了，快回家吧'],
  [21000, 23500, '-帮我出去 -把你的手伸出来'], // 두 사람 대사 — 두 줄로(2026-12-08)
];
for (const mode of ['reject', 'black']) {
  describe(`늦춘 화면이 그림을 못 받으면 늦추기를 거둔다(${mode})`, () => {
    let S;
    let t;
    let tmp;
    before(async () => {
      tmp = fs.mkdtempSync(path.join(fs.realpathSync.native(require('os').tmpdir()), 'lzk-vdfail-'));
      const pre = path.join(tmp, 'prelude.js');
      const broken = mode === 'reject'
        ? `createImageBitmap = () => Promise.reject(new Error('시험: 그림 모으기 실패'));`
        : `{ const real = createImageBitmap; createImageBitmap = () => real(new ImageData(16, 9)); } // 까만(빈) 그림 — 작게(큰 빈 그림을 1초에 30장 만들면 시험 탭이 느려진다)`;
      fs.writeFileSync(pre, `${fs.readFileSync(path.join(__dirname, 'lib/fake-helper.js'), 'utf8')}\n${broken}\n`);
      S = await open({ pages: { 'drama.example.com': pageOf(LONG) }, glossary: '', prelude: pre });
      await S.setMyLang('ko');
      await S.setStore({ 'gm:remoteConfig': { text: fs.readFileSync(path.join(__dirname, '../../config.json'), 'utf8'), at: Date.now() } });
      t = await S.chrome.tab();
      await t.go('https://drama.example.com/ep3');
      await t.click('#go');
    });
    after(async () => {
      if (S) await S.close();
      if (tmp) fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); // 크롬이 프로필을 늦게 놓는다
    });

    test('늦추기를 켰다가 몇 초 안에 거두고, 다시 켜지 않는다', T, async () => {
      await t.until(`document.querySelector('canvas.lzk-vdelay')`, 15000, '늦춘 그림(canvas)');
      const on = await t.ev(`performance.now()`);
      await t.until(`!document.querySelector('canvas.lzk-vdelay')`, mode === 'reject' ? 8000 : 14000, '늦추기 거둠');
      const off = await t.ev(`performance.now()`);
      // 진짜 영상이 다시 보인다(덮은 것 없음) — 3초 동안 다시 켜지지 않는다
      await sleep(3000);
      assert.equal(await t.ev(`!!document.querySelector('canvas.lzk-vdelay')`), false, '다시 켜지 않음');
      const warn = S.chrome.events.filter((e) => e.sessionId === t.s && e.method === 'Runtime.consoleAPICalled' && e.params.type === 'warning')
        .map((e) => e.params.args.map((a) => a.value || '').join(' ')).filter((x) => x.includes('늦춘 화면'));
      assert.ok(warn.length === 1, `까닭을 한 번 남김 ${JSON.stringify(warn)} (켠 뒤 ${Math.round(off - on)}ms 에 거둠)`);
    });

    test('거둔 뒤에도 박힌 자막 번역을 실시간으로 띄운다', T, async () => {
      await played(t, LONG, 'https://drama.example.com/ep3');
      await sleep(1500);
      const ours = await t.ev('__ours');
      const log = await t.ev('__log');
      const report = JSON.stringify({ log, ours });
      // 거둔 뒤에 나온 줄(뒤의 두 줄) 번역이 그 줄이 보이는 동안 뜬다
      for (const zh of ['你这是打算去哪儿', '天快黑了，快回家吧']) {
        const a = [...log].reverse().find((x) => x.text === zh); // 같은 줄이 앞에도 있다 — 거둔 뒤의 것
        const b = log[log.indexOf(a) + 1];
        const shown = ours.find((x) => x.text && x.at > a.at && x.at < b.at + 300);
        assert.ok(shown, `'${zh}' 줄(${Math.round(a.at)}~${Math.round(b.at)}) 번역이 실시간으로 뜸 ${report}`);
      }
      // 두 사람 대사는 사람마다 한 줄씩
      const two = ours.find((x) => x.text.includes('帮我出去'));
      const rows = two ? two.text.split('\n') : [];
      assert.ok(rows.length === 2 && rows.every((l) => l.startsWith('- ')) && two.text.includes('把你的手伸出来'), `두 사람 대사 두 줄 ${report}`);
    });

    test('확장 오류 없음', async () => {
      assert.deepEqual(t.errors(), []);
    });
  });
}
