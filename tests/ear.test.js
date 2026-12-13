// 듣기(2026-12-11): 자막이 아예 없는 유튜브 영상을 이 PC 의 받아쓰기 프로그램이 듣고 옮긴다 — 소리 조각 잇기(earFeed) ·
// 쉬는 곳에서 나누기(earCut) · 받아 적은 글을 대사로(earLines) · 지어낸 말 거르기(earGood) · 남녀(earWho).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, same } = require('./lib/load');

const s = load();
const SR = 16000;
// 세계가 다른 배열(모래 상자) → 이쪽 배열
const arr = (x) => Array.from(x);

function cluster(ms, size, unknown = false) {
  const body = [0xe7, 0x83, (ms >> 16) & 255, (ms >> 8) & 255, ms & 255, ...Array.from({ length: size }, (_, i) => (i * 7) & 63)];
  const len = unknown ? [0x01, 255, 255, 255, 255, 255, 255, 255] : [0x20 | (body.length >> 16), (body.length >> 8) & 255, body.length & 255];
  return [0x1f, 0x43, 0xb6, 0x75, ...len, ...body];
}
const INIT = [0x1a, 0x45, 0xdf, 0xa3, 0x84, 1, 2, 3, 4, 0x18, 0x53, 0x80, 0x67, 0x01, 255, 255, 255, 255, 255, 255, 255, 9, 9, 9];
// 조각들을 먹여 나온 덩이의 [시각, 바이트 수]
function feed(parts) {
  return s.peek(`(() => { const e = { buf: null }; const out = []; for (const p of ${JSON.stringify(parts)}) for (const c of earFeed(e, { init: !!p.init, off: p.off || 0, bytes: new Uint8Array(p.b) })) out.push([c.t, c.file.length, c.file[0]]); return out; })()`);
}

test('webm 소리: 조각이 어디서 잘려 와도 덩이마다 첫머리를 붙여 시각과 함께 나온다', () => {
  const a = cluster(100000, 900);
  const b = cluster(110000, 500);
  const all = [...a, ...b];
  const want = [[100000, INIT.length + a.length, 0x1a], [110000, INIT.length + b.length, 0x1a]];
  same(feed([{ init: 1, b: INIT }, { b: all }]), want);
  same(feed([{ init: 1, b: [...INIT, ...all] }]), want); // 첫머리와 한 조각
  const cut = [{ init: 1, b: INIT }];
  for (let i = 0; i < all.length; i += 97) cut.push({ b: all.slice(i, i + 97) });
  same(feed(cut), want);
  same(feed([{ init: 1, b: INIT }, { b: all, off: 5000 }]).map((x) => x[0]), [105000, 115000]); // 시각 옮기기(timestampOffset)
});

test('webm 소리: 다른 자리로 넘기면 받다 만 덩이는 버리고 새 덩이부터 잇는다', () => {
  const a = cluster(100000, 900);
  const b = cluster(300000, 500);
  same(feed([{ init: 1, b: INIT }, { b: a.slice(0, 300) }, { b }]).map((x) => x[0]), [300000]);
  // 모아 둔 조각의 앞이 잘려 나가(8MB) 덩이 가운데부터 시작해도
  same(feed([{ init: 1, b: INIT }, { b: a.slice(400) }, { b }]).map((x) => x[0]), [300000]);
});

test('webm 소리: 길이를 안 적은 덩이는 다음 덩이가 올 때 나온다', () => {
  same(feed([{ init: 1, b: INIT }, { b: cluster(0, 300, true) }, { b: [] }]), []);
  const two = [...cluster(0, 300, true), ...cluster(5000, 300, true)];
  same(feed([{ init: 1, b: INIT }, { b: two }]).map((x) => x[0]), [0]);
});

test('mp4 소리: moov 를 첫머리로, 조각(moof+mdat)마다 tfdt 시각으로', () => {
  const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  const box = (name, body) => [...u32(body.length + 8), ...[...name].map((c) => c.charCodeAt(0)), ...body];
  const mdhd = box('mdhd', [0, 0, 0, 0, ...u32(0), ...u32(0), ...u32(44100), ...u32(0), 0, 0, 0, 0]);
  const init = [...box('ftyp', [1, 2, 3, 4]), ...box('moov', box('trak', box('mdia', mdhd)))];
  const frag = (t) => [...box('moof', [...box('mfhd', [0, 0, 0, 0]), ...box('traf', box('tfdt', [1, 0, 0, 0, ...u32(0), ...u32(t)]))]), ...box('mdat', Array(200).fill(7))];
  const all = [...box('sidx', [0, 0]), ...frag(441000), ...frag(882000)];
  const parts = [{ init: 1, b: init }];
  for (let i = 0; i < all.length; i += 61) parts.push({ b: all.slice(i, i + 61) });
  same(feed(parts).map((x) => x[0]), [10000, 20000]);
});

// [초, 크기] 들을 이은 소리(말 = 떨리는 소리, 쉼 = 아주 작은 잡음)
function sound(list) {
  const out = [];
  let seed = 1;
  for (const [sec, vol] of list) {
    for (let i = 0; i < sec * SR; i++) {
      seed = (seed * 16807) % 2147483647;
      const noise = seed / 2147483647 - 0.5;
      out.push(vol ? vol * (Math.sin((i * 2 * Math.PI * 700) / SR) * 0.6 + noise * 0.4) : noise * 0.001);
    }
  }
  return out;
}
function cut(list, end = true) {
  const r = s.peek('earCut')(Float32Array.from(sound(list)), [], end);
  return { segs: arr(r.segs).map((g) => [g.a / SR, g.b / SR, g.db.length]), rest: r.rest / SR };
}
const near = (a, b, d = 0.25) => assert.ok(Math.abs(a - b) <= d, `${a} ≈ ${b}`);

test('나누기: 0.6초 쉬는 곳에서 갈라지고, 짧은 숨(0.3초)은 이어진다', () => {
  const { segs } = cut([[0.5, 0], [2, 0.3], [0.7, 0], [1.5, 0.3], [0.3, 0], [1, 0.3], [0.8, 0]]);
  assert.equal(segs.length, 2);
  near(segs[0][0], 0.5);
  near(segs[0][1], 2.5);
  near(segs[1][0], 3.2);
  near(segs[1][1], 6);
});

test('나누기: 쉬지 않는 긴 말은 7초를 넘기지 않게, 가장 조용한 곳에서', () => {
  const { segs } = cut([[0.5, 0], [5, 0.3], [0.2, 0.02], [6, 0.3], [0.8, 0]]);
  assert.ok(segs.length >= 2 && segs.every(([a, b]) => b - a <= 7.4), JSON.stringify(segs));
  near(segs[0][1], 5.6, 0.4);
});

test('나누기: 아직 말하는 중이면 남겨 두었다가 다음 소리와 함께 본다 · 조용하면 아무것도 없다', () => {
  const { segs, rest } = cut([[0.5, 0], [2, 0.3], [0.7, 0], [1.5, 0.3]], false);
  assert.equal(segs.length, 1);
  near(rest, 3.1);
  same(cut([[3, 0]]).segs, []);
});

function lines(text, pattern, t = 10000) {
  // pattern: [칸 수(0.01초), 말소리인가] 들
  const db = pattern.flatMap(([n, on]) => Array(n).fill(on ? -20 : -70));
  return arr(s.peek(`earLines({ t: ${t}, thr: -40, db: ${JSON.stringify(db)} }, ${JSON.stringify(text)})`)).map((l) => [l.start, l.end, l.src]);
}

test('대사로: 문장 부호에서 나누고, 시각은 쉬는 곳에 맞춘다', () => {
  same(lines('他怎么可能会怕呢？川普根本就不在乎这件事情。', [[10, 0], [150, 1], [30, 0], [200, 1], [10, 0]]),
    [[10100, 11600, '他怎么可能会怕呢？'], [11900, 13900, '川普根本就不在乎这件事情。']]);
  // 쉬는 곳이 없으면 글자 수대로
  const two = lines('You never know. They will come back soon.', [[300, 1]]);
  assert.equal(two.length, 2);
  near(two[0][1], 11000, 300);
  assert.equal(two[0][1], two[1][0]);
  assert.equal(lines('It cost 3.5 million for Mr. Kim', [[300, 1]]).length, 1); // 소수점·Mr. 에서는 나누지 않는다
  same(lines('。', [[100, 1]]), []);
});

test('지어낸 말 거르기: 말 길이보다 터무니없이 길거나 같은 말만 되풀이하면 버린다', () => {
  const good = s.peek('earGood');
  assert.ok(good('他怎么可能会怕呢？川普根本就不在乎这件事情。', 3.3));
  assert.ok(good('哈哈哈哈', 1.2));
  assert.ok(good('The committee will meet again tomorrow to discuss the defense budget.', 3.5));
  assert.ok(!good('谢谢观看请订阅我的频道谢谢观看请订阅我的频道谢谢大家', 0.6));
  assert.ok(!good('好的好的好的好的好的好的好的好的好的好的', 9));
  assert.ok(!good('。。', 2));
});

// 듣기는 이 PC 의 프로그램(만든이)이 먼저, 없으면 확장 안의 듣기(내려받은 사람), 둘 다 없으면 꺼짐
test('듣기 고르기: PC 프로그램 → 확장 안 → 꺼짐', async () => {
  const info = (ready) => ({ voice: { total: 1, have: 0, ready: false, can: true, bad: '' }, ear: { total: 1, have: 1, ready, can: true, bad: '' } });
  const gm = (ready) => ({ GM_local: async () => info(ready) });
  const pc = { http: (u) => (u.includes('38311/health') ? '{"status":"ok"}' : u.includes('127.0.0.1') ? null : undefined) };
  const none = { http: (u) => (u.includes('127.0.0.1') ? null : undefined) };
  for (const [opt, up, via] of [[{ ...pc, gm: gm(true) }, true, 'pc'], [{ ...none, gm: gm(true) }, true, 'in'], [{ ...none, gm: gm(false) }, false, ''], [none, false, '']]) {
    const s = load(opt);
    assert.equal(await s.peek('earReady')(), up);
    assert.equal(s.peek('earVia'), via);
  }
});

test('확장 안의 듣기: 받은 답의 번호로 짝을 맞추고, 창이 닫히면 못 들은 것으로 친다', async () => {
  let say, shut;
  const sent = [];
  const s = load({
    gm: {
      GM_local: async () => ({ voice: { ready: false }, ear: { total: 1, have: 1, ready: true, can: true, bad: '' } }),
      GM_localPort: async (p, onMessage, onClose) => ((say = onMessage), (shut = onClose), { post: (m) => sent.push(m), close() {} }),
    },
  });
  s.peek("earVia = 'in'");
  const x = new Float32Array(16000 * 3);
  const a = s.peek('earAsk')(x, 'T');
  const b = s.peek('earAsk')(x, 'T');
  for (let i = 0; i < 20 && sent.length < 2; i++) await new Promise((r) => setTimeout(r, 5));
  assert.equal(sent.length, 2);
  say({ r: 'heard', id: sent[1].id, text: ' Hello  there. ', lang: 'English' });
  say({ r: 'heard', id: sent[0].id, text: '欢迎收看', lang: 'Chinese' });
  same(await a, { lang: 'zh', text: '欢迎收看' });
  same(await b, { lang: 'en', text: 'Hello there.' });
  const c = s.peek('earAsk')(x, 'T');
  await new Promise((r) => setTimeout(r, 10));
  shut();
  assert.equal(await c, null);
});

test('받아 적을 소리: 16000Hz 한 줄 wav', () => {
  const b = Buffer.from(s.peek('earWav(Float32Array.from([0, 0.5, -0.5, 2]))'), 'base64');
  assert.equal(b.toString('latin1', 0, 4) + b.toString('latin1', 8, 12), 'RIFFWAVE');
  assert.equal(b.readUInt32LE(24), 16000);
  same([b.readInt16LE(44), b.readInt16LE(46), b.readInt16LE(48), b.readInt16LE(50)], [0, 16383, -16383, 32767]);
});

test('남녀: 낮은 소리는 남자, 높은 소리는 여자', () => {
  const tone = (hz) => Float32Array.from({ length: SR * 2 }, (_, i) => [1, 2, 3, 4].reduce((a, k) => a + Math.sin((i * 2 * Math.PI * hz * k) / SR) / k, 0) * 0.2);
  for (const [hz, want] of [[130, 'm'], [230, 'f']]) {
    assert.equal(s.peek('earWho')(tone(hz), 0, 2), want);
  }
});

test('들은 곳은 다시 듣지 않는다(되감기·화질 바꾸기로 소리를 다시 받아도), 이어진 소리는 이어 붙인다', () => {
  const r = s.peek(`(() => {
    const e = { heard: [], hist: [], segs: [], tail: null, stopped: true };
    const x = (sec) => new Float32Array(sec * 16000);
    earHear(e, 0, x(10)); earHear(e, 10000, x(10)); earHear(e, 0, x(10)); earHear(e, 15000, x(10)); earHear(e, 60000, x(10));
    return e.heard;
  })()`);
  same(arr(r).map(arr), [[0, 25000], [60000, 70000]]);
});

test('화면의 글: 받아 적은 대사가 있으면 그 말과 같은 글이 30초에 네 줄 나올 때만 자막으로 친다', () => {
  // 들은 말(간체) — 2초마다 한 문장
  const heard = ['你们俩脑子有病就去治', '我又不是你妈', '什么都得惯着你', '这就是老谢那个娇弱的妹妹', '再敢找事就不是踹一脚'];
  const run = (texts, ear) => s.peek(`(() => { const v = { currentTime: 10, playbackRate: 1 };
    hs = { on: true, v, goods: ${JSON.stringify(texts.map((text, i) => ({ t: i * 2000 + 800, text })))} };
    dub = { video: v, ear: ${ear}, asr: true, sentences: ${JSON.stringify(heard.map((src, i) => ({ src, start: i * 2000, end: i * 2000 + 1800 })))} };
    const out = [hsBusy(v), hsYields(hs)]; hs = null; dub = null; return out; })()`);
  const board = ['立法院長韓國瑜明天將針對國防特別條例', '約20人支持8千億版', '支持黨版的立委最後版本看黨團', '中天新媒體請訂閱', '萬億重要嗎不重要視'];
  const subs = ['你們倆腦子有病就去治', '我又不是你媽', '什麼都得慣著你', '這就是老謝那個嬌弱的妹妹', '再敢找事就不是踹一腳']; // 번체 자막
  same(arr(run(board, '{}')), [false, true]);
  same(arr(run(subs, '{}')), [true, false]);
  same(arr(run(subs.slice(0, 2), '{}')), [false, true]); // 두 줄로는 아직
  same(arr(run(board, 'null')), [true, false]); // 자동 자막 영상은 전과 같다
});

test('받아 적은 대사: 시각 차례로 끼워 넣고, 다음 대사까지의 시간을 다시 잰다', () => {
  const r = s.peek(`(() => { const d = { lang: 'zh', sentences: [], translating: true, video: { currentTime: 0 } };
    earPut(d, [{ start: 5000, end: 6000, src: 'b' }]); const b = d.sentences[0]; b.ko = '나'; earPut(d, [{ start: 1000, end: 2000, src: 'a' }]);
    return [d.sentences.map((x) => [x.src, x.start, x.next, x.ko]), d.sentences[1] === b]; })()`);
  same(arr(r[0]).map(arr), [['a', 1000, 5000, null], ['b', 5000, 7500, '나']]);
  assert.equal(r[1], true); // 이미 있던 대사는 그 물건 그대로(읽음 표시·만들어 둔 목소리)
});

test('이어 듣기: 한참 뒤의 말은 12초쯤까지 이어 듣고, 곧 나올 말은 하나씩', () => {
  const take = s.peek('earTake');
  const seg = (a, b) => ({ t: a * 1000, end: b * 1000 });
  const list = [seg(30, 33), seg(33.5, 36), seg(36.2, 38), seg(39, 42), seg(42.3, 45)];
  const pick = (now, vr = 1, l = list, tail = null) => arr(take(l, now * 1000, vr, tail)).map((x) => x.t / 1000);
  same(pick(5), [30, 33.5, 36.2]); // 13초 안에서 절반을 넘긴 뒤 가장 길게 쉰 곳(38~39)까지
  same(pick(29), [30]); // 곧 나온다
  same(pick(26), [30]); // 4초 남음 — 4.8초까지
  same(pick(15, 3), [30]); // 3배속이면 5초밖에 안 남았다 — 6초까지, 쉰 곳에서
  same(pick(5, 1, [seg(30, 33), seg(36, 38)]), [30]); // 3초 쉬었다 — 다른 말
  same(pick(5, 1, [seg(30, 33)], { t: 33500 }), []); // 이어질 말이 곧 온다
  same(pick(20, 1, [seg(30, 33)], { t: 33500 }), [30]);
  same(pick(40, 1, list), [39]); // 지나간 말은 받아 적지 않는다
});

test('이어 듣기: 조각 사이는 조용한 소리로 채우고 시각은 그대로', () => {
  const g = s.peek('earGlue')([{ t: 1000, end: 2000, x: new Float32Array(16000).fill(0.5), db: new Float32Array(100).fill(-20), thr: -40 },
    { t: 2500, end: 3500, x: new Float32Array(16000).fill(0.5), db: new Float32Array(100).fill(-25), thr: -45 }]);
  same([g.t, g.end, g.x.length, g.x[15999], g.x[16001], g.x[24000]], [1000, 3500, 40000, 0.5, 0, 0.5]);
  same([g.db.length, g.db[50], g.db[120], g.db[200], g.thr], [250, 20, -99, 20, 0]);
});

test('대사로: 뜸 들이는 소리는 빼고, 8초가 넘는 문장은 쉼표에서 둘로', () => {
  same(lines('嗯，哎。毕竟呢，汇集了党内的意见。', [[300, 1]]).map((x) => x[2]), ['毕竟呢，汇集了党内的意见。']);
  same(lines('Uhm. Yes.', [[100, 1]]).map((x) => x[2]), ['Yes.']);
  same(lines('面对来自美国国会议员的强力游说，我们的考量跟立场滴水不漏。', [[500, 1], [30, 0], [470, 1]]).map((x) => x[2]), ['面对来自美国国会议员的强力游说，', '我们的考量跟立场滴水不漏。']);
  assert.equal(lines('面对来自美国国会议员的强力游说，我们的考量跟立场滴水不漏。', [[600, 1]]).length, 1);
});

test('남녀: 이어진 말 가운데 짧은 한마디만 다르면 앞뒤를 따른다', () => {
  const go = (list) => arr(s.peek(`(() => { const l = ${JSON.stringify(list.map(([start, end, who]) => ({ start, end, who })))}; earSmooth(l); return l.map((x) => x.who); })()`));
  same(go([[0, 3000, 'm'], [3000, 4300, 'f'], [4300, 8000, 'm']]), ['m', 'm', 'm']);
  same(go([[0, 3000, 'm'], [3900, 5200, 'f'], [6200, 8000, 'm']]), ['m', 'f', 'm']); // 쉬었다 — 다른 사람일 수 있다
  same(go([[0, 3000, 'm'], [3000, 6500, 'f'], [6500, 8000, 'm']]), ['m', 'f', 'm']); // 긴 말
});
