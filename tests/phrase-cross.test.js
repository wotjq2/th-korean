// 문장 교차(1.37.0): 언어별 용어집 '직접 고른 말' 의 값(그 언어 문장) → 한국어 키 → 한국어 / 다른 언어.
// 받은 말(메신저 chatDictLines)과 한국어가 아닌 사용자(koreanToLang·chatKoreanToThai 의 !MY_KO 길)가 crossLookup 으로 쓴다.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load, ROOT } = require('./lib/load');

const config = fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8');
const CUR = '# === 한국어기초사전 끝 — 아래는 직접 고른 말 ===\n';
const files = {
  'glossary-de.txt': '사전낱말=Wörterbuch\n' + CUR + '지금 어디야=Wo bist du gerade?\n고마워=Danke!\n감사합니다=Danke\n잘 자=Gute Nacht\n잘 자요=Gute Nacht\n바뀐 말=Alt\n바뀐 말=Neu\n',
  'glossary-vi.txt': CUR + '고마워=Cảm ơn\n감사합니다=Cảm ơn!\n잘 자=Chúc ngủ ngon\n잘 자요=Ngủ ngon nhé\n지금 어디야=Bạn đang ở đâu?\n',
  'glossary.txt': '지금 어디야=ตอนนี้อยู่ไหน\n',
};
const s = load({ config, glossaryFiles: files, glossary: files['glossary.txt'] });
const cross = s.peek('crossLookup');

test('받은 말: 그 언어 문장 → 한국어 키(띄어쓰기 그대로, 물음표 살림)', async () => {
  assert.equal(await cross('Wo bist du gerade?', 'de', 'ko'), '지금 어디야?');
  assert.equal(await cross('wo bist du gerade', 'de', 'ko'), '지금 어디야'); // 대소문자·문장부호는 보지 않는다
  assert.equal(await cross('Danke', 'de', 'ko'), '고마워'); // 여럿이면 파일에서 먼저 나온 키
});

test('다른 언어로는 건너갈 값이 모두 같을 때만', async () => {
  assert.equal(await cross('Danke', 'de', 'vi'), 'Cảm ơn'); // 고마워·감사합니다 → Cảm ơn / Cảm ơn! (문장부호만 다름)
  assert.equal(await cross('Gute Nacht', 'de', 'vi'), ''); // 잘 자 → Chúc ngủ ngon, 잘 자요 → Ngủ ngon nhé — 다르다
  assert.equal(await cross('Wo bist du gerade?', 'de', 'vi'), 'Bạn đang ở đâu?');
});

test('아래에서 바뀐 값(아래 것이 이긴다)·사전 칸 값은 쓰지 않는다', async () => {
  assert.equal(await cross('Alt', 'de', 'ko'), '');
  assert.equal(await cross('Neu', 'de', 'ko'), '바뀐 말');
  assert.equal(await cross('Wörterbuch', 'de', 'ko'), '');
});

test('태국어로는 한국어 키를 태국어 엔진에 넣어 용어집으로 옮겨질 때만', async () => {
  assert.equal(await cross('Wo bist du gerade?', 'de', 'th'), 'ตอนนี้อยู่ไหน');
  assert.equal(await cross('Danke', 'de', 'th'), ''); // 고마워·감사합니다가 이 시험 용어집에 없다 → 구글로
});

test('너무 긴 말·없는 말은 빈칸(구글로)', async () => {
  assert.equal(await cross('x'.repeat(130), 'de', 'ko'), '');
  assert.equal(await cross('Das habe ich nie gesagt', 'de', 'ko'), '');
});

test('한국어 키가 여럿이면 옛 맞춤법(읍니다)·문장 끝이 없는 말은 뒤로, 그다음 짧은 것', async () => {
  const f = {
    'glossary-zh.txt': CUR + '나는 준비됐읍니다=我准备好了\n준비됐어요=我准备好了\n초면=初次见面\n처음 뵙겠습니다=初次见面\n',
  };
  const t = load({ config, glossaryFiles: f, glossary: '' });
  const c = t.peek('crossLookup');
  assert.equal(await c('我准备好了。', 'zh', 'ko'), '준비됐어요');
  assert.equal(await c('初次见面', 'zh', 'ko'), '처음 뵙겠습니다');
});

// 1.37.7 — 문장 용어집을 모든 번역에: 자막(translateToKorean·hsTranslate)·사진 글자·페이지·끌어 옮기기·번역 도우미가
// 구글보다 먼저 본다. 줄 전체(아니면 문장 하나하나 모두)가 맞을 때만, 말끝 없는 키(만약 — 자막 조각 If)는 버린다.
test('1.37.7: translateToKorean(자막·사진·페이지·도우미 공통)이 문장 용어집을 구글보다 먼저', async () => {
  const f = { 'glossary-de.txt': files['glossary-de.txt'] + '만약=Wenn\n당장=Jetzt\n' };
  const t = load({ config, glossaryFiles: f, glossary: '' });
  const tk = t.peek('translateToKorean');
  const got = await tk(['Wo bist du gerade?', 'Danke!', 'Das habe ich nie gesagt', 'Danke. Gute Nacht.', 'Wenn', 'Jetzt'], 'de');
  assert.equal(got[0], '지금 어디야?');
  assert.equal(got[1], '고마워!'); // 원문 끝 느낌표는 살린다
  assert.equal(got[2], 'Das habe ich nie gesagt?API'); // 없는 말은 구글
  assert.equal(got[3], '고마워 잘 자'); // 문장마다 모두 맞으면 잇는다
  assert.equal(got[4], 'Wenn?API'); // 말끝 없는 키(만약)는 쪼개진 자막 조각 — 구글로
  assert.equal(got[5], 'Jetzt?API');
  assert.deepEqual([...(await tk(['Danke'], 'auto'))], ['Danke?API']); // 로마자인데 언어를 모르면 쓰지 않는다
  assert.deepEqual([...(await tk(['Gute Nacht'], 'de-DE'))], ['잘 자']); // 언어 코드 꼬리(de-DE)
});

test('1.37.7: 글자로 언어를 아는 말(한자 등)은 언어를 몰라도, 끌어 옮기기·화면 자막(hsTranslate)도 용어집 먼저', async () => {
  const f = { 'glossary-zh.txt': CUR + '준비됐어요=我准备好了\n처음 뵙겠습니다=初次见面\n' };
  const t = load({ config, glossaryFiles: f, glossary: '' });
  assert.deepEqual([...(await t.peek('translateToKorean')(['我准备好了。', '我不知道']))], ['준비됐어요', '我不知道?API']);
  assert.deepEqual({ ...(await t.peek('translateSelection')('初次见面')) }, { ko: '처음 뵙겠습니다', via: '용어집' });
  assert.equal(await t.peek('hsTranslate')('初次见面', 'zh'), '처음 뵙겠습니다');
  assert.equal(await s.peek('hsTranslate')('Wo bist du gerade?', 'de'), '지금 어디야?');
});

test('1.37.7: 태국어는 제 길(chatThaiWhole·dubFromGlossary)이 따로 있어 문장 용어집 길로 가지 않는다', async () => {
  assert.deepEqual([...(await s.peek('translateToKorean')(['ตอนนี้อยู่ไหน'], 'th'))], ['ตอนนี้อยู่ไหน?API']);
});
