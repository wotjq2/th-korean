// 구글 한국어 다듬기(koPost, 1.37.8) — 구글이 사람의 말(영상 자막·메신저·번역 도우미)을 합니다체·번역투로 옮긴 것을 해요체로.
// 2026-12-06 공식 한국어 자막(YEyz8tYyKtc, 5개 언어 6,195장면)과 견줘 더 닮아진 규칙만(.dev-tools/ytsubs/kopost-eval.js).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./lib/load');

const post = load().peek('koPost');

test('번역투 줄이기: 그것은·무엇을·할 것이·문장 첫 나는·당신은', () => {
  assert.equal(post('그것은 제가 한 것입니다.'), '그건 제가 한 거예요.');
  assert.equal(post('이것이 뭐야?'), '이게 뭐야?');
  assert.equal(post('무엇을 원하십니까?'), '뭘 원하세요?');
  assert.equal(post('내가 할 수 있는 것이 없어'), '내가 할 수 있는 게 없어');
  assert.equal(post('나는 정말 모릅니다'), '난 정말 몰라요');
  assert.equal(post('당신은 어디에 갔습니까?'), '어디에 갔어요?');
  assert.equal(post('그래. 나는 간다'), '그래. 난 간다');
});

test('합니다체 → 해요체(받침·ㅂ 불규칙·줄기별)', () => {
  assert.equal(post('이것은 제 책입니다'), '이건 제 책이에요');
  assert.equal(post('저는 가수입니다'), '저는 가수예요');
  assert.equal(post('그건 문제가 없습니다'), '그건 문제가 없어요');
  assert.equal(post('오늘 너무 춥습니다'), '오늘 너무 추워요');
  assert.equal(post('정말 아름답습니다'), '정말 아름다워요');
  assert.equal(post('너무 좋습니다!'), '너무 좋아요!');
  assert.equal(post('벌써 갔습니다'), '벌써 갔어요');
  assert.equal(post('안녕하십니까'), '안녕하세요');
  assert.equal(post('기다리십시오.'), '기다리세요.');
  assert.equal(post('아닙니다'), '아니에요');
});

test('굳은 인사·낱말 안·영어 뒤는 그대로', () => {
  for (const s of ['처음 뵙겠습니다', '잘 먹겠습니다!', '다녀오겠습니다', 'Hello 입니다', '그것들은 내 거야', '무엇보다 중요해', '것이다', '나는커녕']) {
    assert.equal(post(s), s, s);
  }
});

test('내 언어가 한국어가 아니면 그대로', () => {
  assert.equal(load({ myLang: 'en' }).peek('koPost')('그것은 제 것입니다'), '그것은 제 것입니다');
});

test('translateToKorean: talk 일 때만, 저장본은 다듬지 않은 그대로', async () => {
  const s = load();
  const tk = s.peek('translateToKorean');
  assert.deepEqual([...(await tk(['그것은 제 것입니다'], 'auto', { talk: true }))], ['그건 제 거예요?API']);
  assert.deepEqual([...(await tk(['그것은 제 것입니다'], 'auto'))], ['그것은 제 것입니다?API']); // 페이지·사진 글자
  assert.deepEqual([...(await tk(['그것은 제 것입니다'], 'auto', { talk: true }))], ['그건 제 거예요?API']); // 저장본에서도
  assert.equal(s.peek('cacheGet')('그것은 제 것입니다', 'ko'), '그것은 제 것입니다?API');
});

test('화면 자막(hsTranslate)도 다듬는다', async () => {
  const s = load();
  assert.equal(await s.peek('hsTranslate')('그것은 제 것입니다', 'en'), '그건 제 거예요?API');
});

test('config.json koPost 칸이 기본 표 뒤에 붙는다', () => {
  const p = load({ config: { koPost: [['아이고', '어머', 'word'], ['(깨진', 'x']] } });
  assert.equal(p.peek('RC').koPost.length, load().peek('RC').koPost.length + 1);
  assert.equal(p.peek('koPost')('아이고 그것은 뭐야'), '어머 그건 뭐야');
});
