// 30개 언어 평등(2026-12-23 사용자: "한국어용은 그런건 안되요 30개국이 평등해야 합니다"): 받는 말 표·번역 다듬기·문장 용어집이
// 어느 원문·어느 내 언어에서나 같은 길로 쓰이는지. 언어 이름을 코드에 적어 넣은 자리가 다시 생기면 여기서 걸린다.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { load } = require('./lib/load');
const base = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config.json'), 'utf8'));
const LANGS = ['ko', ...base.languages.map((l) => l.id)];
const myOf = (id) => (id === 'zh' ? 'zh-CN' : id);
const ZH = /^(zh|zh-TW|yue)$/;
const CUR = '# === 한국어기초사전 끝 — 아래는 직접 고른 말 ===\n';
// 원문마다 한 줄(그 언어 글자로)
const LINE = { ko: '빨리 가자', en: 'copy that', ja: 'もしもし', zh: '知道了', 'zh-TW': '知道了', yue: '點解', th: 'เดี๋ยวมา', lo: 'ໄປກັນເທາະ', km: 'តោះទៅ', my: 'သွားကြမယ်', hi: 'चलो चलें', mr: 'चला जाऊया', bn: 'চলো যাই', ta: 'போகலாம் வா', te: 'వెళ్దాం పద', ar: 'هيا بنا', he: 'בוא נלך', ur: 'چلو چلیں', ru: 'пойдём скорее', mn: 'явцгаая хурдан', es: 'vamos ya', fr: 'allons-y vite', de: 'gehen wir', it: 'andiamo via', pt: 'vamos embora', pl: 'chodźmy już', tr: 'hadi gidelim', id: 'ayo pergi', ms: 'jom pergi', tl: 'tara na nga', vi: 'đi thôi nào' };
const run = (files, my, cfg) => load({ myLang: my, config: { ...base, ...cfg }, glossaryFiles: files, glossary: files['glossary.txt'] || '' });

test('줄은 31개 언어 모두 있다', () => { assert.equal(LANGS.length, 31); assert.deepEqual(Object.keys(LINE).sort(), [...LANGS].sort()); });

test('받는 말 표: 어느 원문에서든, 어느 내 언어로든(한국어 원문·태국어 원문도)', async () => {
  let n = 0;
  for (const to of LANGS) {
    const files = {}, receive = {};
    for (const S of LANGS) if (S !== to) { files[`receive-${S}-x.txt`] = `${LINE[S]}=답 ${S}\n`; receive[S] = `receive-${S}-x.txt`; }
    const s = run(files, myOf(to), { receive: { [to]: receive } });
    for (const S of LANGS) { if (S === to) continue; assert.equal(await s.peek('phraseMineNow')(LINE[S], S === 'zh' ? 'zh-CN' : S), `답 ${S}`, `${S} → ${to}`); n++; }
  }
  assert.equal(n, 31 * 30);
});

test('받는 말 표의 열쇠: 인도·우르두 마침표, 터키어 큰 İ', () => {
  const k = load().peek('receiveKey');
  assert.equal(k('चलो चलें।'), k('चलो चलें'));
  assert.equal(k('چلو چلیں۔'), k('چلو چلیں'));
  assert.equal(k('İmdat!'), k('imdat'));
  assert.notEqual(k('चलो?'), k('चलो'));
});

test('문장 용어집: 한국어 줄을 다른 언어 사용자에게 — 말끝 있는 줄만, 직접 고른 말만', async () => {
  for (const to of LANGS.filter((l) => l !== 'ko' && l !== 'th')) {
    const l = base.languages.find((x) => x.id === to);
    const s = run({ [l.glossary]: `사과=DICT\n${CUR}빨리 가자=GOOD\n배고파=HUNGRY?\n사과=APPLE\n` }, myOf(to), { receive: {} });
    const f = s.peek('phraseMineNow');
    assert.equal(await f('빨리 가자!', 'ko'), 'GOOD!', to);
    assert.equal(await f('배고파?', 'ko'), 'HUNGRY?', to);
    assert.equal(await f('배고파', 'ko'), '', to); // 물음표 없는 줄에 묻는 값을 쓰지 않는다
    assert.equal(await f('사과', 'ko'), '', to); // 홀로 선 이름씨
  }
});

test('문장 용어집: 태국어 줄을 다른 언어 사용자에게(한국어 사용자는 제 길)', async () => {
  const files = { 'glossary.txt': '금방 갈게=เดี๋ยวไปนะ\n' };
  for (const to of LANGS.filter((l) => l !== 'ko' && l !== 'th')) {
    const l = base.languages.find((x) => x.id === to);
    const s = run({ ...files, [l.glossary]: CUR + '금방 갈게=SOON\n' }, myOf(to), { receive: {} });
    assert.equal(await s.peek('phraseMineNow')('เดี๋ยวไปนะ', 'th'), 'SOON', to);
  }
});

test('번역 다듬기(post): 내 언어마다 — 낱말째, 첫 글자 대문자 그대로, 다른 언어 표는 쓰지 않는다', () => {
  const post = Object.fromEntries(LANGS.filter((l) => l !== 'ko').map((l) => [l, [[/^(ja|zh|zh-TW|yue|th|lo|km|my)$/.test(l) ? 'ABC' : 'abc', 'xyz']]]));
  for (const to of LANGS.filter((l) => l !== 'ko')) {
    const p = load({ myLang: myOf(to), config: { ...base, post } }).peek('koPost');
    const nosp = /^(ja|zh|zh-TW|yue|th|lo|km|my)$/.test(to);
    assert.equal(p('abc de'), 'xyz de', to);
    assert.equal(p('Abc de'), 'Xyz de', to);
    assert.equal(p('abcd e'), nosp ? 'xyzd e' : 'abcd e', to);
  }
  assert.equal(load({ config: { ...base, post } }).peek('koPost')('abc 가'), 'abc 가');
  const q = load({ myLang: 'de', config: { ...base, post: { de: [['(ja) doch', '$1'], ['weg', ''], ['[', 'x'], ['a'.repeat(400), 'x']] } } });
  assert.equal(q.peek('RC').post.de.length, 2);
  assert.equal(q.peek('koPost')('Ja doch, geh weg da'), 'Ja, geh da');
  assert.equal(q.peek('koPost')('Weg damit'), 'Damit');
  // 모두 큰 글자로 쓴 말은 큰 글자로, 문장 첫 글자는 크게
  const u = load({ myLang: 'en', config: { ...base, post: { en: [['do not', "don't"]] } } }).peek('koPost');
  assert.equal(u('DO NOT ENTER'), "DON'T ENTER");
  assert.equal(u('Do not enter'), "Don't enter");
  assert.equal(u('I do not know'), "I don't know");
});

test('배운 말 표: 터키어 İ, 넣어 물은 답의 첫 글자, 덜 옮긴 답은 버린다', async () => {
  const files = { 'a.txt': 'imdat=>help me\nunmöglich=>no way\n' };
  const cfg = { receive: {}, subPrep: {}, learn: { en: { tr: 'a.txt', de: 'a.txt' } } };
  const tr = await run(files, 'en', cfg).peek('learnNow')('İmdat! Yangın var', 'tr');
  assert.equal(tr.put('İmdat! Yangın var'), 'help me! Yangın var');
  const de = await run(files, 'en', cfg).peek('learnNow')('Ach, unmöglich', 'de');
  const q = de.put('Ach, unmöglich');
  assert.equal(de.kept(q, 'Ach, no way', 'Oh, impossible'), false); // Ach 가 옮겨지지 않았다
  assert.equal(de.kept(q, 'oh, no way', 'Oh, impossible'), true);
  assert.equal(de.kept(q, 'Ach, no way', 'Ach, impossible'), true); // 그냥 물은 답에도 있던 말(이름)
  assert.equal(de.post('oh, no way', 'Oh, impossible'), 'Oh, no way');
  assert.equal(de.post('oh, no way'), 'oh, no way');
});

test('config.json 의 post(번역 다듬기): 모든 규칙이 읽히고, 뜻이 달라지는 자리는 그대로 둔다', () => {
  const cfg = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'config.json'), 'utf8'));
  const p = (l) => load({ myLang: myOf(l), config: cfg }).peek('koPost');
  const rc = load({ config: cfg }).peek('RC');
  for (const [l, r] of Object.entries(cfg.post)) assert.equal(rc.post[l].length, r.length, `${l} — 버려진 규칙이 있다`);
  const T = {
    en: [["I do not know, I am going to stay.", "I don't know, I'm going to stay."], ['Let us help you.', 'Let us help you.'], ['I know who you are.', 'I know who you are.'], ['You can not only win.', 'You can not only win.']],
    fr: [["Cela est vrai.", "C'est vrai."], ["Cela dit, c'est vrai.", "Cela dit, c'est vrai."]],
    de: [['Daher kenne ich dich.', 'Daher kenne ich dich.'], ['Ich bin von daher.', 'Ich bin von daher.']],
    zh: [['自然而然就会了', '自然而然就会了'], ['按返回键', '按返回键']],
    'zh-TW': [['購買力很強', '購買力很強'], ['觀看次數很多', '觀看次數很多']],
    th: [['ความต้องการที่จะชนะ', 'ความต้องการที่จะชนะ'], ['ออกไปหากิน', 'ออกไปหากิน']],
    tl: [['Nangangailangan ako ng tulong.', 'Kailangan ko ng tulong.']],
    ko: [['그는 "모른다"고 말했다.', '그는 "모른다"고 말했어.']],
  };
  for (const [l, a] of Object.entries(T)) for (const [x, y] of a) assert.equal(p(l)(x), y, `${l}: ${x}`);
});
