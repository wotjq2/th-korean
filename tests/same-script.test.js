// 같은 글자를 쓰는 언어(2026-12-24, 사용자: "30개국 모든 언어가 동등해야 합니다"). 한국어·태국어처럼 저만 쓰는 글자가 있는 언어
// 기준으로 짠 자리가 일본어↔중국어, 아랍어↔우르두어, 힌디어↔마라티어, 러시아어↔몽골어, 로마자 언어 12개에서는 '이미 내 말' 로 보거나
// 이미 바꾼 글을 또 바꾸려 들었다.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { load, same } = require('./lib/load');
const base = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config.json'), 'utf8'));
const LANGS = ['ko', ...base.languages.map((l) => l.id)];
const myOf = (id) => (id === 'zh' ? 'zh-CN' : id);
const SAY = {
  ko: ['지금 어디야?', '내일 봐요'], en: ['Where are you now?', 'See you tomorrow'], ja: ['今どこにいるの？', '明日また会いましょう'], zh: ['你现在在哪里？', '我们明天见吧'],
  'zh-TW': ['你現在在哪裡？', '我們明天見吧'], yue: ['你而家喺邊度？', '聽日見啦，唔該晒'], th: ['ตอนนี้อยู่ไหน', 'เจอกันพรุ่งนี้'], lo: ['ຕອນນີ້ຢູ່ໃສ', 'ພົບກັນມື້ອື່ນ'], km: ['ឥឡូវនៅឯណា', 'ជួបគ្នាថ្ងៃស្អែក'],
  my: ['အခု ဘယ်မှာလဲ', 'မနက်ဖြန် တွေ့မယ်'], vi: ['Bây giờ bạn ở đâu?', 'Hẹn gặp lại ngày mai'], id: ['Kamu di mana sekarang?', 'Sampai jumpa besok'], ms: ['Awak di mana sekarang?', 'Jumpa esok'], tl: ['Nasaan ka ngayon?', 'Kita tayo bukas'],
  hi: ['तुम अभी कहाँ हो?', 'मैं कल आपसे मिलूँगा'], mr: ['तू आता कुठे आहेस?', 'मी उद्या तुला भेटतो'], bn: ['তুমি এখন কোথায়?', 'কাল দেখা হবে'], ta: ['இப்போது எங்கே இருக்கிறாய்?', 'நாளை சந்திப்போம்'], te: ['ఇప్పుడు ఎక్కడ ఉన్నావు?', 'రేపు కలుద్దాం'],
  ur: ['تم اس وقت کہاں ہو؟', 'کل ملتے ہیں'], ar: ['أين أنت الآن؟', 'أراك غدا يا صديقي'], he: ['איפה אתה עכשיו?', 'נתראה מחר'], tr: ['Şimdi neredesin?', 'Yarın görüşürüz'], ru: ['Где ты сейчас?', 'До завтра, я позвоню'], mn: ['Чи одоо хаана байна?', 'Маргааш уулзъя, би залгана'],
  de: ['Wo bist du gerade?', 'Bis morgen'], fr: ['Où es-tu maintenant ?', 'À demain'], es: ['¿Dónde estás ahora?', 'Hasta mañana'], it: ['Dove sei adesso?', 'Ci vediamo domani'], pt: ['Onde você está agora?', 'Até amanhã'], pl: ['Gdzie teraz jesteś?', 'Do zobaczenia jutro'],
};
// 읽는 데 어려움이 없는 짝: 간체 ↔ 번체, 광둥어 사용자가 읽는 표준 중국어
const readable = (S, to) => (/^zh/.test(S) && /^(zh|yue)/.test(to));
const LATIN = new Set(['en', 'vi', 'id', 'ms', 'tl', 'tr', 'de', 'fr', 'es', 'it', 'pt', 'pl']);

test('메신저: 어느 내 언어에서든 남의 말은 옮기고 내 말은 그대로 둔다(31×31)', () => {
  assert.deepEqual(Object.keys(SAY).sort(), [...LANGS].sort());
  for (const to of LANGS) {
    const s = load({ myLang: myOf(to), config: base });
    const foreign = s.peek('chatForeign'), mine = s.peek('isMyText');
    for (const S of LANGS) for (const t of SAY[S]) {
      if (S === to) { if (!LATIN.has(to)) { assert.equal(foreign(t), false, `${to} 사용자의 제 말: ${t}`); assert.equal(mine(t), true, `${to}: ${t}`); } continue; }
      if (readable(S, to)) continue;
      assert.equal(foreign(t), true, `${S} → ${to}: ${t}`);
      assert.equal(mine(t), false, `${S} 를 ${to} 로 봄: ${t}`);
    }
  }
});

test('글자만으로 알아보는 언어: 아랍·키릴·데바나가리 글자도 언어마다의 표시로', () => {
  const f = load({ config: base }).peek('chatScriptLang');
  for (const id of ['ar', 'ur', 'hi', 'mr', 'ru', 'mn', 'ja', 'yue', 'zh-TW']) for (const t of SAY[id]) assert.equal(f(t), id, t);
  for (const t of SAY.zh) assert.equal(f(t), 'zh-CN', t);
  assert.equal(f('буруу'), null); // 표시가 없으면 모름
  assert.equal(f('سلام'), null); // 페르시아어도 쓰는 말
});

test('일본어 사용자: 가나 없는 일본어는 내 말, 표시 있는 한자말은 중국어', () => {
  const s = load({ myLang: 'ja', config: base }), f = s.peek('otherLang');
  for (const t of ['了解', '大丈夫', '是非', '我慢', '東京駅前', '映画計画', '不要', '意識不明', '今日中']) assert.equal(f(t), '', t);
  assert.equal(f('我知道了'), 'zh-CN');
  assert.equal(f('明天見'), 'zh-TW');
  assert.equal(f('佢喺度'), 'yue');
  // 표시가 없으면 구글이 알아본 언어로
  assert.equal(s.peek('chatForeign')('恭喜發財'), s.peek('otherLang')('恭喜發財') !== '');
  s.peek('chatLangCache').set('恭喜', 'zh-CN');
  assert.equal(s.peek('chatForeign')('恭喜'), true);
  s.peek('chatLangCache').set('了解', 'ja');
  assert.equal(s.peek('chatForeign')('了解'), false);
});

test('바꾼 글을 또 바꾸지 않는다: 같은 글자를 쓰는 언어끼리(영어 → 스페인어, 중국어 → 일본어 …)', () => {
  for (const [my, to, typed, made] of [['en', 'es', 'hello', 'hola'], ['de', 'en', 'Danke', 'Thank you'], ['vi', 'id', 'xin chào', 'halo'], ['zh-CN', 'ja', '你好', 'こんにちは、元気'], ['ja', 'zh', '了解です', '知道了'],
    ['ar', 'ur', 'شكرا', 'شکریہ'], ['ru', 'mn', 'спасибо', 'баярлалаа'], ['hi', 'mr', 'धन्यवाद जी', 'धन्यवाद'], ['ko', 'en', '안녕', 'hello'], ['th', 'en', 'สวัสดี', 'hello']]) {
    const s = load({ myLang: my, config: base }), f = s.peek('isMine');
    assert.equal(f(typed, to), true, `${my} → ${to}`);
    s.peek("(ourText = " + JSON.stringify(made) + ")");
    assert.equal(f(made, to), false, `${my} → ${to}: ${made}`);
    assert.equal(f(` ${made} `, to), false);
    assert.equal(f(typed, to), true); // 새로 친 내 말은 바꾼다
  }
});

test('간체 ↔ 번체는 바꿀 수 있다(중국 사람이 대만 쇼피에서), 제 글자끼리는 그대로', () => {
  assert.equal(load({ myLang: 'zh-CN', config: base }).peek('isMine')('蓝牙耳机', 'zh-TW'), true);
  assert.equal(load({ myLang: 'zh-TW', config: base }).peek('isMine')('藍牙耳機', 'zh'), true);
  assert.equal(load({ myLang: 'zh-TW', config: base }).peek('isMine')('藍牙耳機', 'zh-TW'), false);
  assert.equal(load({ myLang: 'zh-CN', config: base }).peek('isMine')('蓝牙耳机', 'zh'), false);
  assert.equal(load({ myLang: 'th', config: base }).peek('isMine')('หูฟัง', 'th'), false);
});

test('번역이 안 된 결과: 내 글자가 남았을 때만 — 두 언어에서 같은 말(ok·No·이름)은 그대로 보낸다', () => {
  const f = (my) => load({ myLang: my, config: base }).peek('untranslated');
  assert.equal(f('en')('ok', 'es'), false);
  assert.equal(f('es')('No', 'it'), false);
  assert.equal(f('vi')('Paul', 'en'), false);
  assert.equal(f('en')('', 'es'), true);
  assert.equal(f('ko')('안녕', 'en'), true);
  assert.equal(f('ko')('hello', 'en'), false);
  assert.equal(f('th')('สวัสดี', 'en'), true);
  assert.equal(f('ja')('こんにちは', 'zh'), true);
  assert.equal(f('ja')('知道了', 'zh'), false);
  assert.equal(f('zh-CN')('東京', 'ja'), false);
  assert.equal(f('zh-CN')('你好', 'en'), true);
  assert.equal(f('ar')('شکریہ', 'ur'), false);
  assert.equal(f('ru')('баярлалаа', 'mn'), false);
  assert.equal(f('ru')('привет', 'en'), true);
});

test('낱말·문장 교차: 번체 사용자는 번체 용어집, 간체 ↔ 번체는 사전을 거치지 않는다', async () => {
  const CUR = '# === 한국어기초사전 끝 — 아래는 직접 고른 말 ===\n';
  const files = { 'glossary-en.txt': CUR + '내일 봐요=See you tomorrow\n', 'glossary-zh.txt': CUR + '내일 봐요=明天见（简体）\n', 'glossary-zh-TW.txt': CUR + '내일 봐요=明天見（繁體）\n', 'glossary-ja.txt': CUR + '내일 봐요=また明日\n' };
  const x = async (my, from, to, t) => load({ myLang: my, config: base, glossaryFiles: files }).peek('crossLookup')(t, from, to);
  assert.equal(await x('zh-TW', 'en', 'zh-TW', 'See you tomorrow'), '明天見（繁體）');
  assert.equal(await x('zh-CN', 'en', 'zh-CN', 'See you tomorrow'), '明天见（简体）');
  assert.equal(await x('zh-TW', 'zh-TW', 'ja', '明天見（繁體）'), 'また明日');
  assert.equal(await x('en', 'en', 'zh-TW', 'See you tomorrow'), '明天見（繁體）');
  assert.equal(await x('zh-CN', 'zh-CN', 'zh-TW', '明天见（简体）'), '');
});

test('원문 손질(srcPrep): 어느 내 언어로 옮기든 같은 글, 첫 글자 대문자 그대로', () => {
  const lines = [['th', 'ฉันจะไห้ทำงาน'], ['th', 'เย็นไว้นะ'], ['en', 'brb in five minutes'], ['fr', 'Dsl je suis en retard'], ['tr', 'nbr iyi misin'], ['ru', 'мб завтра'], ['ja', 'とりま行こう'], ['tl', 'cge bukas na lang'], ['vi', 'tôi cx vậy']];
  const first = {};
  for (const to of LANGS) {
    const f = load({ myLang: myOf(to), config: base }).peek('srcPrep');
    for (const [S, t] of lines) {
      if (S === to) continue;
      const got = f(t, S);
      assert.notEqual(got, t, `${S} → ${to}: ${t}`);
      first[t] = first[t] || got;
      assert.equal(got, first[t], `${S} → ${to}`);
    }
  }
  assert.match(first['Dsl je suis en retard'], /^D/);
  // 중국어끼리는 글자만 바꾸면 된다 — 뜻을 풀지 않는다. 광둥어 말은 푼다
  assert.equal(load({ myLang: 'zh-TW', config: base }).peek('srcPrep')('条子来了', 'zh'), '条子来了');
  assert.notEqual(load({ myLang: 'en', config: base }).peek('srcPrep')('条子来了', 'zh'), '条子来了');
});

test('자막 언어를 모를 때: 같은 글자를 쓰는 다른 언어를 내 말로 보지 않는다', () => {
  const lang = (my, text) => { const s = load({ myLang: my, config: base }); const d = { sentences: [], lang: '' }; s.peek('dubSetCues'); try { s.peek('dubSetCues')(d, [{ start: 0, end: 1000, text }]); } catch { /* 화면 없는 시험 */ } return d.lang; };
  assert.equal(lang('ja', '我们明天去哪里？'), 'zh-CN');
  assert.equal(lang('zh-CN', '今日はどこへ行くの'), 'ja');
  assert.equal(lang('ja', '今日はどこへ行くの'), 'ja');
  assert.equal(lang('ar', 'تم کہاں ہو'), 'ur');
  assert.equal(lang('ar', 'أين أنت الآن'), 'ar');
  assert.equal(lang('mn', 'Где ты сейчас'), 'ru');
  assert.equal(lang('ko', 'สวัสดีครับ'), 'th');
});
