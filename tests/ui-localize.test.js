// 화면 글 옮기기(내 언어가 한국어가 아닐 때 '한' 단추·창의 한국어를 그 언어로): 우리가 써 넣은 글을 다시 옮기지 않는다.
// 2026-11-21 2단계 시험에서 찾음 — 번역 답에 원래 한국어가 섞여 오면('번역' → '번역 Translate') 속성(title 등)을
// 고치고 → 그 변화를 MutationObserver 가 보고 → 또 고치기를 끝없이 되풀이해 페이지가 멈췄다(글 노드에는 막이가 있었다).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./lib/load');

const withTr = (tr) => load({ myLang: 'en', store: { 'uiTr:en': tr } });

function fakeEl(attrs) {
  return {
    attrs: { ...attrs },
    sets: 0,
    getAttribute(a) { return a in this.attrs ? this.attrs[a] : null; },
    setAttribute(a, v) { this.attrs[a] = String(v); this.sets++; },
  };
}

test('속성: 옮긴 글에 한국어가 남아도 다시 옮기지 않는다(멈춤 막기)', () => {
  const fix = withTr({ 번역: '번역 Translate' }).peek('uiFixAttrs');
  const el = fakeEl({ title: '번역' });
  fix(el);
  assert.equal(el.attrs.title, '번역 Translate');
  for (let i = 0; i < 5; i++) fix(el); // MutationObserver 가 우리 변화를 보고 다시 부른 것
  assert.equal(el.attrs.title, '번역 Translate');
  assert.equal(el.sets, 1);
});

test('속성: 사이트·우리 코드가 새 한국어를 쓰면 그것은 다시 옮긴다', () => {
  const fix = withTr({ 번역: 'Translate', 설정: 'Settings' }).peek('uiFixAttrs');
  const el = fakeEl({ title: '번역', placeholder: '설정' });
  fix(el);
  assert.equal(el.attrs.title, 'Translate');
  assert.equal(el.attrs.placeholder, 'Settings');
  el.attrs.title = '설정'; // 단추 이름이 바뀌었다
  fix(el);
  assert.equal(el.attrs.title, 'Settings');
});

test('글 노드: 옮긴 글에 한국어가 남아도 다시 옮기지 않는다', () => {
  const fixText = withTr({ 번역: '번역 Translate' }).peek('uiFixText');
  const node = { nodeValue: '번역', isConnected: true };
  fixText(node);
  assert.equal(node.nodeValue, '번역 Translate');
  for (let i = 0; i < 5; i++) fixText(node);
  assert.equal(node.nodeValue, '번역 Translate');
});

test('화면 글 표(1.37.0): ui-<내 언어>.txt 값이 구글 사본보다 먼저, 받으면 사본도 표 값으로', async () => {
  const ui = '# === 화면 글 — 아래는 직접 고른 말 ===\n켜기=Turn on\n닫기=Close window\n';
  const s = load({ myLang: 'es', store: { 'uiTr:es': { 닫기: 'cerca', 설정: 'Configuración' } }, glossaryFiles: { 'ui-es.txt': ui } });
  const rep = s.peek('uiReplace');
  rep('설정'); // 처음 부르면 표를 받기 시작한다
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(rep('켜기'), 'Turn on');
  assert.equal(rep('닫기'), 'Close window'); // 구글 사본 'cerca'(가까이) 대신
  assert.equal(rep('설정'), 'Configuración'); // 표에 없으면 사본
  assert.equal(s.store['uiTr:es'].닫기, 'Close window');
  // 내 언어가 한국어면 표를 받지 않는다
  const k = load({ myLang: 'ko', glossaryFiles: { 'ui-ko.txt': ui } });
  k.peek('uiTableLoad')();
  assert.equal(k.requests.filter((u) => /ui-/.test(u)).length, 0);
});

// 1.39.2: 영상 창의 상태 줄('한국어 자막 · 영어 · 120문장 · 읽음 5개')은 숫자가 바뀔 때마다 통째로 구글에 물었고, 구글은
// 한국어로 보는 사람이 아닌데도 '한국어' 라고 옮겼다. 이제 토막마다, 숫자 자리는 {n} 으로 표에서 찾는다.
const uiTxt = (...l) => ['# === 화면 글 — 아래는 직접 고른 말 ===', ...l, ''].join('\n');
async function withTable(myLang, txt, store = {}) {
  const s = load({ myLang, store, glossaryFiles: { [`ui-${myLang}.txt`]: txt } });
  s.peek('uiReplace')('설정'); // 처음 부르면 표를 받기 시작한다
  await new Promise((r) => setTimeout(r, 20));
  return s;
}

test('화면 글 표: 숫자가 든 글은 {n} 으로 찾고 숫자를 그대로 넣는다', async () => {
  const s = await withTable('es', uiTxt('영상을 {n}초 늦춰 자막 시각을 맞춤=video retrasado {n} s', '전부 {n}개 중 {n}개=solo {n}'));
  const rep = s.peek('uiReplace');
  assert.equal(rep('영상을 2.1초 늦춰 자막 시각을 맞춤'), 'video retrasado 2.1 s');
  assert.equal(rep('전부 3개 중 2개'), null); // 숫자 자리 수가 맞지 않는 값은 쓰지 않는다
});

test("화면 글 표: ' · ' 로 이은 상태 줄은 토막마다 찾고, 다 알면 구글에 묻지 않는다", async () => {
  const s = await withTable('es', uiTxt('한국어 자막=Subtítulos en español', '영어=inglés', '{n}문장=frases: {n}', '못 옮김 {n}문장=sin traducir: {n}', '자동=Automático', '읽음 {n}개=leídas: {n}', '건너뜀 {n}개=omitidas: {n}'));
  const rep = s.peek('uiReplace');
  const q = s.peek('uiQueue');
  q.clear();
  assert.equal(rep('한국어 자막 · 영어 · 120문장 · 못 옮김 3문장 · 자동 · 읽음 5개 · 건너뜀 0개'),
    'Subtítulos en español · inglés · frases: 120 · sin traducir: 3 · Automático · leídas: 5 · omitidas: 0');
  assert.equal(q.size, 0);
  // 모르는 토막만 줄에 세운다(통째로가 아니라)
  assert.equal(rep('한국어 자막 · 구자라트어 · 7문장'), null);
  assert.deepEqual([...q], ['구자라트어']);
});

test("화면 글 표: '=' 가 든 글은 열쇠에 '＝' 로 적혀 있다", async () => {
  const s = await withTable('es', uiTxt('표시 고정 (원문＝한국어, 한 줄에 하나=Texto fijo (original=lo que se muestra, uno por línea'));
  assert.equal(s.peek('uiReplace')('표시 고정 (원문=한국어, 한 줄에 하나)'), 'Texto fijo (original=lo que se muestra, uno por línea)');
});

test('화면 글 표: 확장 창(popup.js)도 같은 방법으로 찾는다', () => {
  const fs = require('fs');
  const path = require('path');
  const body = (f) => {
    const m = /function uiLook\(run\) \{[\s\S]*?\n\s*\}\n/.exec(fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n'));
    return m[0].replace(/squashUi/g, 'squash').replace(/\s+/g, ' ').trim();
  };
  assert.equal(body('extension/src/popup.js'), body('th-korean.user.js'));
});

test('글 방향: 아랍어·히브리어·우르두어 창은 오른쪽에서 왼쪽, 나머지는 왼쪽에서 오른쪽', () => {
  for (const [l, want] of [['ar', 'rtl'], ['he', 'rtl'], ['ur', 'rtl'], ['en', 'ltr'], ['ko', 'ltr'], ['th', 'ltr']])
    assert.equal(load({ myLang: l }).peek('uiDir')({}).dir, want, l);
});

test('내 언어를 바꾸면 화면 글 표도 새 언어 것으로(1.39.2 — 새로 고칠 때까지 옛 언어 글이 나왔다)', async () => {
  const s = load({ myLang: 'es', glossaryFiles: { 'ui-es.txt': uiTxt('켜기=Encender'), 'ui-fr.txt': uiTxt('켜기=Activer') } });
  const rep = s.peek('uiReplace');
  rep('켜기');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(rep('켜기'), 'Encender');
  s.peek('applyMyLang')('fr');
  rep('켜기');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(rep('켜기'), 'Activer');
});

test('맨 처음 깔았을 때: 표를 받는 동안에는 구글에 묻지 않고, 표에 있는 말은 끝내 묻지 않는다', async () => {
  const s = load({ myLang: 'es', glossaryFiles: { 'ui-es.txt': uiTxt('켜기=Encender') } });
  s.peek('uiReplace')('켜기'); // 표가 아직 없다 — 줄에 선다
  assert.equal(s.peek('uiQueue').size, 1);
  await s.peek('uiFlush')();
  assert.equal(s.peek('uiQueue').size, 0);
  assert.equal(s.requests.filter((u) => /translate/.test(u)).length, 0);
});
