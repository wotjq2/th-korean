// 페이지 언어 알아보기(pageLangFrom) — 언어를 고르지 않았을 때 입력칸의 내 말을 그 페이지 언어로 바꿀지 정한다.
// 2026-12-31 사용자: 한국어 자료 사이트가 lang="en" 이라고 적혀 있어, 고르지 않은 '→ EN' 이 뜨고 검색어가 영어로 바뀌었다.
// 어느 내 언어에서나 같아야 한다 — 글은 스토어 설명(extension/store-texts, 26개 언어)을 쓴다.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load } = require('./lib/load');

const DIR = path.join(__dirname, '..', 'extension', 'store-texts');
const config = fs.readFileSync(path.join(__dirname, '..', 'config.json'), 'utf8');
const FILES = { 'zh-CN': 'zh_CN', 'zh-TW': 'zh_TW', pt: 'pt_BR', tl: 'fil' };
const LANGS = 'ko ar bn de en es tl fr he hi id it ja mr ms pl pt ru ta te th tr vi zh-CN zh-TW'.split(' ');
const TEXT = Object.fromEntries(LANGS.map((l) => [l, fs.readFileSync(path.join(DIR, `${FILES[l] || l}.txt`), 'utf8')]));
const made = {};
const detect = (my, lang, text) => (made[my] ||= load({ myLang: my, config }).peek('pageLangFrom'))(lang, () => text);
const id = (l) => (l === 'zh-CN' ? 'zh' : l);

test('내 언어 사이트가 lang="en" 이라고 잘못 밝혀도 내 언어 페이지로 안다 — 모든 언어', () => {
  const bad = [];
  for (const my of LANGS) {
    if (my === 'en') continue;
    const got = detect(my, 'en', TEXT[my]);
    if (got) bad.push(`${my}: ${got}`);
  }
  assert.deepEqual(bad, []);
  assert.equal(detect('en', 'de', TEXT.en), '', '영어 사용자, lang="de" 라고 적힌 영어 사이트');
});

test('진짜 외국어 페이지는 그대로 그 언어 — 읽는 사람마다', () => {
  const bad = [];
  for (const my of LANGS) {
    for (const page of LANGS) {
      if (page.split('-')[0] === my.split('-')[0]) continue;
      if (/^(hi|mr)$/.test(page) && /^(hi|mr)$/.test(my)) continue; // 힌디어 ↔ 마라티어는 글자가 같아 예전부터 모름(바꾸지 않음)
      const got = detect(my, page, TEXT[page]);
      if (got !== id(page)) bad.push(`${my} 사용자, ${page} 페이지: '${got}'`);
    }
  }
  assert.deepEqual(bad, []);
});

test('영어 파일 이름이 많은 한국어 자료 사이트(한글 449·로마자 1,034)는 한국어 페이지, 한국어가 조금 섞인 영어 글은 영어', () => {
  assert.equal(detect('ko', 'en', '가'.repeat(449) + ' ' + 'Ballad '.repeat(172)), '');
  assert.equal(detect('ko', 'en', '가'.repeat(100) + ' ' + 'Ballad '.repeat(172)), 'en');
  assert.equal(detect('ko', '', 'Ballad '.repeat(172)), '', '밝힌 언어가 없는 로마자 페이지는 모름');
});
