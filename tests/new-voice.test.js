// 새 목소리 더빙(2026-12-11): 말 빠르기 고르기(nvFit) · 읽을 글(nvText) · 감정 어림(nvMood) · 남녀 가르기(nvPitch·nvSex) ·
// 더빙할 때 자막 나누기(dubSentences 의 apart) · 목소리가 없는 판에서는 예전 목소리 그대로.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, same } = require('./lib/load');

test('말 빠르기: 시간이 넉넉하면 보통 빠르기, 모자라면 꼭 필요한 만큼만', () => {
  const fit = load().peek('nvFit');
  assert.equal(fit([{ start: 0, next: 3000, sec: 2 }], 0, 1, 1.6), 1);
  const r = fit([{ start: 0, next: 2000, sec: 3 }], 0, 1, 1.6); // 3초짜리를 2초 + 0.5초 안에
  assert.ok(r >= 1.2 && r <= 1.24, String(r));
  assert.equal(fit([{ start: 0, next: 1000, sec: 5 }], 0, 1, 1.6), 1.6); // 아무리 급해도 한도까지만
});

test('말 빠르기: 뒤 대사가 빽빽하면 미리 서두르고, 뒤에 빈틈이 있으면 서두르지 않는다', () => {
  const fit = load().peek('nvFit');
  const tight = [{ start: 0, next: 2000, sec: 2.4 }, { start: 2000, next: 4000, sec: 2.4 }, { start: 4000, next: 6000, sec: 2.4 }];
  const loose = [{ start: 0, next: 2000, sec: 2.4 }, { start: 2000, next: 8000, sec: 2.4 }, { start: 8000, next: 12000, sec: 2.4 }];
  assert.ok(fit(tight, 0, 1, 1.6) > 1.08);
  assert.equal(fit(loose, 0, 1, 1.6), 1);
});

test('말 빠르기: 영상을 빨리 돌리면 그만큼 시간이 준다', () => {
  const fit = load().peek('nvFit');
  const one = [{ start: 0, next: 4000, sec: 3 }];
  assert.equal(fit(one, 0, 1, 2.4), 1);
  assert.ok(fit(one, 0, 2, 2.4) >= 1.2);
});

test('읽을 글: 괄호 속 설명·음표·ㅋㅋㅋ·말머리 줄표는 읽지 않는다', () => {
  const text = load().peek('nvText');
  assert.equal(text('(한숨) 알았어'), '알았어.');
  assert.equal(text('♪ 사랑해요 ♪'), '사랑해요.');
  assert.equal(text('진짜 웃기다 ㅋㅋㅋ'), '진짜 웃기다.');
  assert.equal(text('- 누구야?\n- 나야!'), '누구야? 나야!');
  assert.equal(text('[박수]'), '');
  assert.equal(text('…'), '');
  assert.equal(text('2023-12-11 회의'), '2023-12-11 회의.'); // 날짜의 줄표는 그대로
});

test('감정: 뚜렷한 말이 있을 때만', () => {
  const mood = load().peek('nvMood');
  same(mood('闭嘴！', '닥쳐!'), { 'emotions.angry': 1.8 });
  same(mood('救命啊', '살려 주세요!'), { 'emotions.scared': 4 });
  same(mood("I'm so sorry", '정말 미안해'), { 'emotions.sad': 2.5 });
  same(mood('恭喜你', '축하해'), { 'emotions.happy': 2 });
  assert.equal(mood('今天天气不错', '오늘 날씨 좋네'), null);
  assert.equal(mood('Run the program', '프로그램을 돌려'), null);
});

test('남녀 가르기: 소리 높이 120Hz = 남자, 230Hz = 여자, 잡음·조용함 = 모름', () => {
  const s = load();
  const pitch = s.peek('nvPitch');
  const voice = (hz, sr) => Float32Array.from({ length: 2048 }, (_, i) => 0.2 * (Math.sin((2 * Math.PI * hz * i) / sr) + 0.6 * Math.sin((4 * Math.PI * hz * i) / sr)));
  for (const sr of [44100, 48000]) {
    assert.ok(Math.abs(pitch(voice(120, sr), sr) - 120) < 6, `${sr} 120 → ${pitch(voice(120, sr), sr)}`);
    assert.ok(Math.abs(pitch(voice(230, sr), sr) - 230) < 12, `${sr} 230 → ${pitch(voice(230, sr), sr)}`);
  }
  assert.equal(pitch(new Float32Array(2048), 48000), 0);
  let seed = 7;
  const noise = Float32Array.from({ length: 2048 }, () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.4);
  assert.equal(pitch(noise, 48000), 0);
  const sex = s.peek('nvSex');
  assert.equal(sex([118, 125, 0, 130, 122, 140]), 'm');
  assert.equal(sex([220, 235, 0, 240, 228, 260]), 'f');
  assert.equal(sex([190, 192, 195, 198, 189]), ''); // 어중간하면 모름
  assert.equal(sex([118, 0, 0, 125]), ''); // 너무 적게 들었다
});

test('더빙할 때는 마침표 없는 자막을 이어 붙이지 않는다 — 두 사람의 말이 한 목소리가 되지 않게', () => {
  const sents = load().peek('dubSentences');
  const cues = [{ start: 0, end: 700, text: '宋妙' }, { start: 900, end: 1500, text: '你哪位' }, { start: 1650, end: 3000, text: '我是秦克' }];
  assert.equal(sents(cues, 'zh').length, 1); // 예전(자막만): 한 덩이
  same(sents(cues, 'zh', true).map((x) => x.src), ['宋妙', '你哪位', '我是秦克']);
  const en = [{ start: 0, end: 1500, text: "I'm going to take the open space" }, { start: 1520, end: 3000, text: 'and build houses on it.' }, { start: 3100, end: 4000, text: 'Really?' }];
  same(sents(en, 'en', true).map((x) => x.src), ["I'm going to take the open space and build houses on it.", 'Really?']);
});

// 유튜브 중국 드라마 YEyz8tYyKtc 40:14~40:46 의 한국어 자막 그대로
const CHOPPED = [[14370, 1830, '. 이 여자가 사황의 여동생이야? 사황'], [16270, 2000, '도 나처럼 냉혹해 .'], [18800, 830, '또 시비 걸면'], [19730, 1530, '발로 차는 걸로 끝나지 않을 거야.'],
  [26700, 830, '도와줘! 저 녀석이 우리 형'], [27600, 1430, '이랑 나를 때리려고 해'], [29100, 400, '!'], [44000, 870, '저는 친커입니다'], [45100, 970, '. 형님과 함께 왔어요.']]
  .map(([start, d, text]) => ({ start, end: start + d, text }));

test('기계가 토막 낸 자막: 줄 첫머리의 마침표·조사를 앞 줄로 옮겨 문장을 되살린다', () => {
  const s = load();
  same(s.peek('dubSentences')(CHOPPED, 'ko').map((x) => x.src), [
    '이 여자가 사황의 여동생이야? 사황도 나처럼 냉혹해.', '또 시비 걸면 발로 차는 걸로 끝나지 않을 거야.', '도와줘! 저 녀석이 우리 형이랑 나를 때리려고 해!', '저는 친커입니다.', '형님과 함께 왔어요.']);
  const ok = [{ start: 0, end: 900, text: '...그래서' }, { start: 1000, end: 2000, text: '¿Qué?' }];
  assert.equal(s.peek('dubMend')(ok, 'ko'), ok); // 멀쩡한 자막은 손대지 않는다
});

test('토막 난 자막인지 안다 — 사람이 만든 자막은 아니다', () => {
  const chopped = load().peek('dubChopped');
  const many = (f) => Array.from({ length: 100 }, (_, i) => ({ start: i * 1000, end: i * 1000 + 900, text: f(i) }));
  assert.equal(chopped(many((i) => (i % 8 ? '안녕하세요' : '. 안녕하세요'))), true);
  assert.equal(chopped(many((i) => (i % 50 ? '안녕하세요' : ', 안녕하세요'))), false);
  assert.equal(chopped(many(() => '...안녕하세요')), false); // 말줄임표로 시작하는 것은 사람도 쓴다
  assert.equal(chopped(CHOPPED), false); // 몇 줄로는 모른다
});

test('토막 난 자막 대신 쓸 자막: 원래 말소리의 언어부터, 내 언어·자동 자막은 빼고', () => {
  const list = load({ myLang: 'ko' }).peek('ytInstead');
  const tracks = ['nl', 'de', 'en', 'ja', 'zh', 'zh-Hant', 'fr', 'ko', 'en:asr'];
  same(list(tracks, 'zh'), ['zh', 'zh-Hant', 'en', 'nl']);
  same(list(tracks, 'fr'), ['fr', 'en', 'nl', 'de']);
  same(list(tracks, ''), ['en', 'nl', 'de', 'ja']); // 자동 자막(en:asr)이 말소리
  same(list(['en', 'ja', 'zh', 'es', 'es:asr', 'ko'], ''), ['es', 'en', 'ja', 'zh']);
  same(list(['zh', 'vi', 'ar'], ''), ['zh', 'vi', 'ar']); // 모르면 유튜브가 준 차례
  same(list(null, ''), []);
});

test('읽을 글: 첫머리의 마침표·끝의 쉼표·부호 앞 빈칸은 읽지 않는다', () => {
  const text = load().peek('nvText');
  assert.equal(text('. 형님과 함께 왔어요.'), '형님과 함께 왔어요.');
  assert.equal(text('송먀오,'), '송먀오.');
  assert.equal(text('도 나처럼 냉혹해 .'), '도 나처럼 냉혹해.');
});

test('더빙할 때 숨도 안 쉬고 이어지는 줄은 한 사람의 말이라 붙인다', () => {
  const sents = load().peek('dubSentences');
  const line = (list) => list.map(([start, d, text]) => ({ start, end: start + d, text }));
  const real = line([[3600, 1330, '你们俩脑子有病就去治'], [5600, 870, '我又不是你妈'], [6500, 930, '什么都得惯着你'], [29100, 300, '大哥'], [29500, 1800, '这个城里知青抢我们的蘑菇'], [31330, 900, '不给就动手'], [32370, 1300, '这兵哥骨相不错']]);
  same(sents(real, 'zh', true).map((x) => x.src), ['你们俩脑子有病就去治', '我又不是你妈，什么都得惯着你', '大哥，这个城里知青抢我们的蘑菇，不给就动手', '这兵哥骨相不错']);
  // 틈이 아예 없으면(0초) 자막 도구가 늘여 붙인 것일 수 있다 — 붙이지 않는다. 너무 길어져도 붙이지 않는다.
  assert.equal(sents(line([[0, 1000, '宋妙'], [1000, 1000, '你哪位']]), 'zh', true).length, 2);
  assert.equal(sents(line([[0, 3000, '他从小就住在这个村子里'], [3050, 4000, '后来去了很远很远的地方']]), 'zh', true).length, 2);
});

test('뉴스 화면의 글을 박힌 자막으로 잘못 알면 20초 뒤 자리를 내준다 — 진짜 자막(30초에 넷 이상)은 그대로 맡는다', () => {
  const s = load();
  const run = (goods, times) => s.peek(`(() => { const v = { currentTime: 0, playbackRate: 1 }; hs = { on: true, v, goods: ${JSON.stringify(goods.map((t) => ({ t, text: 'x' })))} };
    const out = ${JSON.stringify(times)}.map((t) => { v.currentTime = t; return hsBusy(v); }); hs = null; return out; })()`);
  const all = (n) => Array.from({ length: n }, (_, i) => i); // 1초마다 본다
  const news = run([1000, 2000, 17000, 31000], all(61));
  same([news[5], news[19], news[25], news[60]], [true, true, false, false]);
  const drama = run(all(60).filter((x) => x % 5 === 0).map((x) => x * 1000), all(61));
  assert.ok(drama.every(Boolean));
  same(run([], [0, 4, 8, 100, 104, 108]).slice(3), [true, true, true]); // 넘긴 자리에서는 다시 20초를 준다
});

test('몽키판(GM_local 없음)과 자료를 받지 않은 사람은 예전 목소리 그대로', async () => {
  const s = load();
  assert.equal(await s.peek('localLoad')(), null);
  assert.equal(s.peek('nvHave()'), false);
  assert.equal(s.peek('nvUse()'), false);
  const have = (o) => load({ gm: { GM_local: async () => ({ voice: { total: 9, have: 9, ready: true, can: true, bad: '', ...o }, ear: { total: 9, have: 0, ready: false, can: true, bad: '' } }) } });
  for (const [o, want] of [[{}, true], [{ ready: false, have: 3 }, false], [{ can: false }, false], [{ bad: 'slow' }, false]]) {
    const t = have(o);
    assert.equal(t.peek('nvHave()'), false); // 물어보기 전에는 모른다
    await t.peek('localLoad')();
    assert.equal(t.peek('nvHave()'), want, JSON.stringify(o));
    assert.equal(t.peek('localReady')('ear'), false);
  }
});

test('쓰는 중에 다 받으면 다음 말부터 새 목소리로', async () => {
  const i = { total: 9, have: 3, ready: false, can: true, bad: '', getting: true };
  const s = load({ gm: { GM_local: async () => ({ voice: { ...i }, ear: { ...i } }) } });
  await s.peek('localLoad')();
  s.peek("nvState = 'no'");
  Object.assign(i, { have: 9, ready: true, getting: false });
  await s.peek('localLoad')();
  assert.equal(s.peek('nvState'), 'off');
  assert.equal(s.peek('nvHave()'), true);
});

test('목소리 모델이 모르는 언어(미얀마어·라오어·크메르어·몽골어·광둥어)와 시험에서 말이 틀린 언어(아랍어·히브리어)는 예전 목소리', () => {
  for (const [my, want] of [['ko', 'ko'], ['zh-TW', 'zh'], ['iw', ''], ['ar', ''], ['fil', 'tl'], ['tl', 'tl'], ['my', ''], ['lo', ''], ['km', ''], ['mn', ''], ['yue', '']])
    assert.equal(load({ myLang: my }).peek('nvLang')(), want, my);
});
