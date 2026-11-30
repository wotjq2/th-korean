// 1.37.6 — 다음 스토어 묶음으로 미뤄 둔 고침 세 가지.
//  1) 언어별 용어집 찾기: 친 그대로 → 쉼표 뺀 꼴 → 한국어 다듬기(koPrep) 거친 꼴. 2026-11-29 찾음: 다듬기는 구글에만 넘어가
//     '내가 할께'·'넹 알겠어요' 가 용어집에 안 맞았고, 쉼표 든 키('괜찮아, 걱정하지 마')는 쉼표 없이 친 말과 안 맞았다.
//  2) 태국어 엔진 '~다고 했어 / ~다고 했잖아' — 예전에는 ไม่เป็นไรแล้วแล้ว·ก็ทำแล้วไง 처럼 แล้ว 가 겹치거나 뜻이 사라졌다.
//  3) koPrep·subPrep 한도(5,000·3,000개, 칸 300자) + 첫 글자로 건너뛰기(결과는 그대로, 빠르게).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load, ROOT } = require('./lib/load');

const config = fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8');
const sent = (s) => s.requests.filter((u) => u.includes('translate.googleapis.com'));

test('언어별 용어집: 쉼표가 있든 없든 맞는다(키 쪽·친 말 쪽 모두)', async () => {
  const files = { 'glossary-en.txt': '괜찮아, 걱정하지 마=It\'s okay, don\'t worry\n응 알겠어=Yeah, got it\n' };
  const s = load({ config, glossaryFiles: files });
  const en = s.peek('TYPE_LANGS').find((l) => l.id === 'en');
  const look = s.peek('langGlossaryLookup');
  assert.equal(await look('괜찮아 걱정하지 마', en), "It's okay, don't worry");
  assert.equal(await look('괜찮아, 걱정하지 마.', en), "It's okay, don't worry");
  assert.equal(await look('응, 알겠어', en), 'Yeah, got it');
  assert.equal(await look('응 알겠어', en), 'Yeah, got it');
});

test('언어별 용어집: 친 그대로 없으면 한국어 다듬기(할께 → 할게, 넹 → 네, 머해 → 뭐 해)를 거친 꼴로', async () => {
  const files = { 'glossary-en.txt': '내가 할게=I\'ll do it\n네 알겠어요=Yes, got it\n뭐 해=What are you doing?\nㅋㅋ=lol\n' };
  const s = load({ config, glossaryFiles: files });
  const en = s.peek('TYPE_LANGS').find((l) => l.id === 'en');
  const toLang = s.peek('koreanToLang');
  assert.equal(JSON.stringify(await toLang('내가 할께', en)), JSON.stringify({ thai: "I'll do it", via: '용어집' }));
  assert.equal(JSON.stringify(await toLang('넹 알겠어요', en)), JSON.stringify({ thai: 'Yes, got it', via: '용어집' }));
  assert.equal(JSON.stringify(await toLang('머해?', en)), JSON.stringify({ thai: 'What are you doing?', via: '용어집' }));
  assert.equal(sent(s).length, 0); // 구글에 묻지 않았다
  // 친 그대로 맞는 키가 먼저(다듬은 꼴로 바꾸지 않는다)
  assert.equal(await s.peek('langGlossaryLookup')('ㅋㅋ', en), 'lol');
});

test('언어별 용어집: 먼저 맞은 키가 정한다 — 물음 입력에 평서 값이면 다음 키로 가지 않고 구글로', async () => {
  const files = { 'glossary-en.txt': '내가 할게=I\'ll do it\n' };
  const s = load({ config, glossaryFiles: files });
  const en = s.peek('TYPE_LANGS').find((l) => l.id === 'en');
  assert.equal(await s.peek('langGlossaryLookup')('내가 할께?', en), '');
});

test('언어별 용어집: 쉼표 뺀 꼴은 개수(용어집 칸 안내의 m.size)에 들지 않는다', async () => {
  const files = { 'glossary-en.txt': '괜찮아, 걱정하지 마=It\'s okay\n고마워=Thanks\n' };
  const s = load({ config, glossaryFiles: files });
  const m = await s.peek('langGlossaryMap')('glossary-en.txt');
  assert.equal(m.size, 2);
});

const THAI = [
  '괜찮아=ไม่เป็นไร', '먹었어=กินแล้ว', '했어=แล้ว', '했잖아=ก็ทำแล้วไง', '바빠=ยุ่ง', '학생이야=เป็นนักเรียน',
  '미안하다고했잖아=ก็ขอโทษแล้วไง', '사랑해=รักนะ',
].join('\n');

test('태국어: ~다고 했잖아 = บอกแล้วไงว่า…, ~다고 했어 = บอกว่า… (แล้ว 가 겹치지 않는다)', async () => {
  const s = load({ config, glossary: THAI, host: 'www.messenger.com' });
  const th = s.peek('chatKoreanToThai');
  const t = async (ko) => (await th(ko)).thai;
  assert.equal(await t('괜찮다고 했잖아'), 'บอกแล้วไงว่าไม่เป็นไร');
  assert.equal(await t('괜찮다고 했어'), 'บอกว่าไม่เป็นไร');
  assert.equal(await t('먹었다고 했잖아'), 'บอกแล้วไงว่ากินแล้ว');
  assert.equal(await t('간다고 했잖아'), 'บอกแล้วไงว่าไป'); // 한 글자 줄기(가) — 예전 ก็ทำแล้วไง
  assert.equal(await t('바쁘다고 했잖아'), 'บอกแล้วไงว่ายุ่ง');
  assert.equal(await t('학생이라고 했잖아'), 'บอกแล้วไงว่าเป็นนักเรียน');
  assert.equal(await t('사랑한다고 했잖아'), 'บอกแล้วไงว่ารัก'); // 값 끝의 นะ 는 뗀다
  assert.equal(await t('간다고 했잖아요'), 'บอกแล้วไงว่าไปครับ');
  // 통째 키가 먼저
  assert.equal(await t('미안하다고 했잖아'), 'ก็ขอโทษแล้วไง');
});

test('태국어: ~다고 했어 꼴인데 따옴 마디를 모르면 엉뚱하게 잇지 않고 번역에 맡긴다', async () => {
  const s = load({ config, glossary: THAI, host: 'www.messenger.com' });
  const r = await s.peek('chatKoreanToThai')('모르는말이라고 했잖아');
  assert.notEqual(r.via, '용어집');
});

test('첫 글자 모음(rxFirstChars): 둘러보기는 건너뛰고 묶음은 안을, 모르면 null', () => {
  const f = load().peek('rxFirstChars');
  const set = (x) => (x ? [...x].sort().join('') : null);
  assert.equal(set(f('넘|넘넘|넘나')), '넘');
  assert.equal(set(f('(?<=[가-힣])께(?=요|$)')), '께');
  assert.equal(set(f('(?:yyds|YYDS)')), 'Yy');
  assert.equal(set(f('(很|超|有夠|真)(?:機掰|雞掰)')), '很有真超');
  assert.equal(set(f('(?<![0-9])666+(?![0-9])')), '6');
  assert.equal(set(f('ㅋ{2,}')), 'ㅋ');
  assert.equal(set(f('😢+')), '😢');
  for (const src of ['[ㅠㅜ]+', '\\d+원', '.요', '가?나', '(?:가|나)?다', '가*', '가{0,2}나', '(?<name>가)', '^$'])
    assert.equal(f(src), null, src);
});

test('koPrep·subPrep: 첫 글자로 건너뛰어도 결과는 모든 규칙을 차례로 돌린 것과 같다', () => {
  const s = load({ config });
  const RC = s.peek('RC');
  const naive = (t, rules) => rules.reduce((x, [re, to]) => x.replace(re, to), t);
  const ko = ['ㄱㄱ 지금 출발', '낼 할께요 ㅋㅋㅋ', '넘 이쁘다 ㅠㅠ', '방콕할래', '2억 5천이에요', '아무 말 없음', 'ㅇㅋㅇㅋ 머해'];
  const apply = s.peek('rxApplyRules');
  for (const t of ko) assert.equal(apply(t, RC.koPrep), naive(t, RC.koPrep), t);
  for (const t of ['もしもし、元気？', 'なんぼや', '普通の文です']) assert.equal(apply(t, RC.subPrep.ja), naive(t, RC.subPrep.ja), t);
  for (const t of ['靠北啦', '麥香魚好吃', 'yyds 666']) assert.equal(apply(t, RC.subPrep.zh), naive(t, RC.subPrep.zh), t);
  // 바꾼 말의 글자로 다음 규칙이 걸린다(앞 규칙이 만든 글자)
  assert.equal(apply('ab', [[/a/gu, 'c', new Set(['a'])], [/c/gu, 'd', new Set(['c'])]]), 'db');
});

test('한도: koPrep 5,000개·subPrep 3,000개까지, 칸은 300자까지 받는다', () => {
  const ko = Array.from({ length: 5200 }, (_, i) => [`규칙${i}번`, `바꿈${i}`]);
  ko[4990] = ['마지막규칙', '바뀜'];
  ko[10] = ['긴' + 'ㄱ'.repeat(250), '짧']; // 251자 — 받는다
  ko[11] = ['너무긴' + 'ㄱ'.repeat(300), 'x']; // 303자 — 버린다
  const sub = { ja: Array.from({ length: 3100 }, (_, i) => [`語${i}号`, `x${i}`]) };
  sub.ja[2999] = ['終わりの規則', '最後'];
  const s = load({ config: { koPrep: ko, subPrep: sub } });
  const RC = s.peek('RC');
  const base = load().peek('RC');
  assert.equal(RC.koPrep.length - base.koPrep.length, 4999);
  assert.equal(s.peek('koPrep')('마지막규칙'), '바뀜');
  assert.equal(RC.subPrep.ja.length - (base.subPrep.ja || []).length, 3000);
  assert.equal(s.peek('subPrep')('終わりの規則', 'ja'), '最後');
});
