// 받는 말 표(1.38.0): 영상에 자주 나오는 짧은 줄 → 사람 자막이 가장 많이 쓴 말(config.json receive[내 언어][원문 언어] = 용어집
// 저장소 파일 '그 언어 줄=내 언어'). 2026-12-07 영화 자막 묶음(OPUS OpenSubtitles, 사람 자막 쌍)에서 잰 어긋남:
// どうも → 아무래도(구글), ハイ → 높은(구글), こんにちは → 인사해(문장 용어집을 거꾸로 읽음).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load, ROOT } = require('./lib/load');

const base = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));
const config = JSON.stringify({ ...base, receive: { ko: { ja: 'receive-ja-ko.txt' } } });
const CUR = '# === 한국어기초사전 끝 — 아래는 직접 고른 말 ===\n';
const files = {
  'receive-ja-ko.txt': '# 받는 말\nどうも=고마워요\nハイ=안녕\nこんにちは=안녕하세요\nこんにちは？=여보세요?\n待て=잠깐\n待て=기다려\n',
  'glossary-ja.txt': CUR + '인사해=こんにちは\n잘 자=おやすみ\n',
};
const s = load({ config, glossaryFiles: files });
const mine = (t, from = 'ja') => s.peek('phraseMine')(t, from, 5000);

test('받는 말 표가 먼저: 구글·문장 용어집이 어긋나는 짧은 말', async () => {
  assert.equal(await mine('どうも'), '고마워요');
  assert.equal(await mine('ハイ'), '안녕');
  assert.equal(await mine('こんにちは'), '안녕하세요'); // 문장 용어집(인사해=こんにちは)보다 먼저
  assert.equal(await mine('待て'), '기다려'); // 아래 것이 이긴다
});

test('물음표 줄은 따로, 느낌표·말줄임은 살린다', async () => {
  assert.equal(await mine('こんにちは？'), '여보세요?');
  assert.equal(await mine('こんにちは!'), '안녕하세요!');
  assert.equal(await mine('どうも…'), '고마워요…');
  assert.equal(await mine('ハイ？'), ''); // 표에 물음표 줄이 없다 — 구글로
});

test('표에 없으면 문장 용어집, 문장마다도', async () => {
  assert.equal(await mine('おやすみ'), '잘 자');
  assert.equal(await mine('どうも。おやすみ。'), '고마워요 잘 자');
  assert.equal(await mine('どうも。知らない人だ。'), ''); // 한 문장이라도 없으면 통째로 구글
});

test('다른 언어 줄·내 언어가 다르면 쓰지 않는다', async () => {
  assert.equal(await mine('どうも', 'zh'), '');
  const en = load({ config, glossaryFiles: files, myLang: 'en' });
  assert.equal(await en.peek('phraseMine')('どうも', 'ja', 5000), '');
});

test('config.json receive 칸: 틀린 언어·파일 이름은 버린다', () => {
  const bad = JSON.stringify({ ...base, receive: { ko: { ja: '../x.txt', zh: 'a b.txt', en: 'receive-en-ko.txt', 'zz-!!': 'y.txt' }, '??': { ja: 'z.txt' } } });
  assert.deepEqual(JSON.parse(JSON.stringify(load({ config: bad }).peek('RC').receive)), { ko: { en: 'receive-en-ko.txt' } });
  assert.deepEqual(JSON.parse(JSON.stringify(load({ config: JSON.stringify({ ...base, receive: undefined }) }).peek('RC').receive)), {});
});
