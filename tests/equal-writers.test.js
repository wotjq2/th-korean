// 30개 언어 평등 — 보내는 말(2026-12-24): 말투(높임·편한 말)·내 성별·웃음·꾸밈·태국어 끝말을 한국어로 쓸 때만이 아니라 어느 언어로 써도 살린다.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { load } = require('./lib/load');
const base = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config.json'), 'utf8'));
const LANGS = ['ko', ...base.languages.map((l) => l.id)];
const myOf = (id) => (id === 'zh' ? 'zh-CN' : id);

// 쓰는 언어마다 [높임, 편한 말] — 영어·히브리어는 말투가 드러나지 않고, 중국어·아랍어는 높임만 드러난다
const SAY = {
  ko: ['바쁘세요?', '밥 먹었어?'], ja: ['お忙しいですか？', '忙しいの？'], de: ['Sind Sie beschäftigt?', 'Bist du beschäftigt?'], fr: ['Êtes-vous occupé ?', 'Tu es occupé ?'],
  es: ['¿Está usted ocupado?', '¿Y tú estás ocupado?'], it: ['Scusi, è occupato?', 'E tu sei occupato?'], pt: ['O senhor está ocupado?', 'Tu estás ocupado?'],
  ru: ['Вы заняты?', 'Ты занят?'], pl: ['Czy pan jest zajęty?', 'Czy ty jesteś zajęty?'], tr: ['Siz meşgul müsünüz?', 'Sen meşgul müsün?'],
  hi: ['क्या आप व्यस्त हैं?', 'क्या तुम व्यस्त हो?'], ur: ['کیا آپ مصروف ہیں؟', 'کیا تم مصروف ہو؟'], bn: ['আপনি কি ব্যস্ত?', 'তুমি কি ব্যস্ত?'], mr: ['तुम्ही व्यस्त आहात का?', 'तू व्यस्त आहेस का?'],
  ta: ['நீங்கள் பிஸியா?', 'நீ பிஸியா?'], te: ['మీరు బిజీగా ఉన్నారా?', 'నువ్వు బిజీగా ఉన్నావా?'], mn: ['Та завгүй юу?', 'Чи завгүй юу?'], id: ['Apakah Anda sibuk?', 'Kamu sibuk?'],
  ms: ['Adakah anda sibuk?', 'Awak sibuk?'], tl: ['Busy po ba kayo?', 'Busy ka ba?'], vi: ['Dạ anh có bận không ạ?', 'Cậu có bận không?'], th: ['ยุ่งไหมครับ', 'มึงยุ่งไหมวะ'],
  lo: ['ທ່ານຫຍຸ້ງບໍ?', 'ມຶງຫຍຸ້ງບໍ?'], km: ['តើលោករវល់ទេ?', 'ឯងរវល់ទេ?'], my: ['ခင်ဗျား အလုပ်ရှုပ်နေလား', 'မင်း အလုပ်ရှုပ်နေလား'],
  zh: ['您忙吗？', ''], 'zh-TW': ['您忙嗎？', ''], yue: ['您忙唔忙呀？', ''], ar: ['هل حضرتك مشغول؟', ''], en: ['', ''], he: ['', ''],
};
// 말투가 드러나지 않는 줄
const PLAIN = {
  ko: '김치찌개', ja: 'りんご', de: 'Der Zug kommt um acht.', fr: 'Le train arrive à huit heures.', es: 'El tren llega a las ocho.', it: 'Il treno arriva presto.', pt: 'O trem chega cedo.', ru: 'Поезд придёт в восемь.',
  pl: 'Pociąg przyjedzie o ósmej.', tr: 'Tren sekizde geliyor.', hi: 'ट्रेन आठ बजे आएगी।', ur: 'ٹرین آٹھ بجے آئے گی۔', bn: 'ট্রেন আটটায় আসবে।', mr: 'ट्रेन आठ वाजता येईल.', ta: 'ரயில் எட்டு மணிக்கு வரும்.',
  te: 'రైలు ఎనిమిది గంటలకు వస్తుంది.', mn: 'Галт тэрэг найман цагт ирнэ.', id: 'Kereta tiba jam delapan.', ms: 'Kereta api tiba pukul lapan.', tl: 'Darating ang tren sa alas otso.', vi: 'Tàu đến lúc tám giờ.',
  th: 'รถไฟมาถึงแปดโมง', lo: 'ລົດໄຟມາຮອດແປດໂມງ', km: 'រថភ្លើងមកដល់ម៉ោងប្រាំបី', my: 'ရထား ရှစ်နာရီမှာ ရောက်တယ်', zh: '火车八点到。', 'zh-TW': '火車八點到。', yue: '火車八點到。', ar: 'يصل القطار في الثامنة.',
  en: 'The train arrives at eight.', he: 'הרכבת מגיעה בשמונה.',
};
// 쓰는 사람의 웃음
const LOL = {
  ko: 'ㅋㅋㅋ', ja: 'www', th: '5555', lo: '555', km: 'ហាហា', my: 'ဟားဟား', zh: '哈哈哈', 'zh-TW': '哈哈', yue: '哈哈', es: 'jajaja', pt: 'kkkk', fr: 'mdr', it: 'ahahah', ru: 'хахаха', mn: 'хаха', tr: 'sjsjsj',
  id: 'wkwkwk', vi: 'hihi', he: 'חחח', ar: 'هههه', ur: 'ہاہاہا', hi: 'हाहा', mr: 'हाहाहा', bn: 'হাহা', ta: 'ஹாஹா', te: 'హాహా', en: 'lol', de: 'haha', pl: 'haha', ms: 'hahaha', tl: 'haha',
};

function google(fn) {
  const asked = [];
  const http = (url) => {
    if (!/translate\.googleapis\.com/.test(url)) return undefined;
    const sl = (url.match(/[?&]sl=([^&]*)/) || [])[1];
    const tl = (url.match(/[?&]tl=([^&]*)/) || [])[1];
    const qs = [...url.matchAll(/[?&]q=([^&]*)/g)].map((m) => decodeURIComponent(m[1].replace(/\+/g, ' ')));
    qs.forEach((q) => asked.push([sl, tl, q]));
    if (url.includes('translate_a/t')) return JSON.stringify(qs.map((q) => fn(q, sl, tl)));
    return JSON.stringify([[[fn(qs[0], sl, tl), qs[0]]]]);
  };
  return { http, asked };
}
const bare = JSON.stringify({ ...base, receive: {} });
const run = (my, http, store = {}, config = bare, extra = {}) => load({ myLang: myOf(my), config, http, store, ...extra });
const lang = (s, id) => s.peek('TYPE_LANGS').find((l) => l.id === id);

test('줄은 31개 언어 모두 있다', () => {
  for (const t of [SAY, PLAIN, LOL]) assert.deepEqual(Object.keys(t).sort(), [...LANGS].sort());
});

test('말투 알아보기: 어느 언어로 써도 높임·편한 말·모름', () => {
  for (const my of LANGS) {
    const k = run(my).peek('speechKind');
    const [p, c] = SAY[my];
    if (p) assert.equal(k(p), 'P', `${my} ${p}`);
    if (c) assert.equal(k(c), 'C', `${my} ${c}`);
    assert.equal(k(PLAIN[my]), '', `${my} ${PLAIN[my]}`);
  }
});

// 받는 말은 독일어(독일어로 쓰는 사람은 프랑스어)
const TO = {
  de: { P: ['Bist du beschäftigt?', 'Herr, sind Sie beschäftigt?', 'Sind Sie beschäftigt?'], C: ['Sind Sie beschäftigt?', 'Hey Kumpel, bist du beschäftigt?', 'Bist du beschäftigt?'] },
  fr: { P: ['Tu es occupé ?', 'Monsieur, êtes-vous occupé ?', 'Êtes-vous occupé ?'], C: ['Vous êtes occupé ?', 'Hé mon pote, tu es occupé ?', 'Tu es occupé ?'] },
};
test('높임·편한 말: 그냥 옮긴 말의 말투가 틀리면 신호를 붙여 다시, 맞으면 그대로 — 쓰는 언어 31개 모두', async () => {
  for (const my of LANGS) {
    const to = my === 'de' ? 'fr' : 'de';
    for (const [i, kd] of [[0, 'P'], [1, 'C']]) {
      const line = SAY[my][i];
      if (!line) continue;
      const [bad, cued, good] = TO[to][kd];
      const g = google((q, sl, tl) => (tl === 'en' ? 'Are you busy?' : /^(Sir|Hey buddy), /.test(q) ? cued : bad));
      const s = run(my, g.http);
      assert.equal((await s.peek('koreanToLang')(line, lang(s, to))).thai, good, `${my} ${line}`);
      assert.deepEqual(g.asked.map((a) => a[2]), [line, line, `${kd === 'P' ? 'Sir' : 'Hey buddy'}, are you busy?`], my);
      // 이미 맞으면 신호를 쓰지 않는다
      const g2 = google((q, sl, tl) => (tl === 'en' ? 'Are you busy?' : good));
      const s2 = run(my, g2.http);
      assert.equal((await s2.peek('koreanToLang')(line, lang(s2, to))).thai, good, my);
      assert.equal(g2.asked.length, 2, my);
    }
    // 말투가 드러나지 않는 줄은 그냥 한 번
    const g3 = google(() => 'x');
    const s3 = run(my, g3.http);
    await s3.peek('koreanToLang')(PLAIN[my], lang(s3, to));
    assert.equal(g3.asked.length, 1, `${my} ${PLAIN[my]}`);
  }
});

test('신호를 쓰지 않을 짝(speech.polite.skip): 적은 짝만 그냥 옮기고, 이상한 값은 버린다', async () => {
  const config = JSON.stringify({ ...base, receive: {}, speech: { ...base.speech, polite: { ...(base.speech || {}).polite, skip: ['ko>de', 'zh-TW>de', 'ja > de', 7] } } });
  for (const [my, cued] of [['ko', false], ['zh-TW', false], ['ja', true], ['fr', true]]) {
    const g = google((q, sl, tl) => (tl === 'en' ? 'Are you busy?' : /^Sir, /.test(q) ? 'Herr, sind Sie beschäftigt?' : 'Bist du beschäftigt?'));
    const s = run(my, g.http, {}, config);
    const { thai } = await s.peek('koreanToLang')(SAY[my][0], lang(s, 'de'));
    assert.equal(thai, cued ? 'Sind Sie beschäftigt?' : 'Bist du beschäftigt?', my);
  }
});

test('신호가 여럿인 언어: 반대 말투가 아닌 답이 나올 때까지, 끝내 안 되면 그냥 옮긴 말', async () => {
  const ask = async (fn) => {
    const g = google(fn);
    const s = run('de', g.http);
    return [(await s.peek('koreanToLang')('Bist du beschäftigt?', lang(s, 'hi'))).thai, g.asked.map((a) => a[2])];
  };
  const [out, qs] = await ask((q, sl, tl) => (tl === 'en' ? 'Are you busy?' : q.startsWith('Hey kid, ') ? 'अरे बच्चे, क्या तुम व्यस्त हो?' : q.startsWith('Hey buddy, ') ? 'अरे दोस्त, क्या आप व्यस्त हैं?' : 'क्या आप व्यस्त हैं?'));
  assert.equal(out, 'क्या तुम व्यस्त हो?');
  assert.deepEqual(qs.slice(2), ['Hey buddy, are you busy?', 'Hey kid, are you busy?']);
  const [same] = await ask((q, sl, tl) => (tl === 'en' ? 'Are you busy?' : /^Hey /.test(q) ? 'मित्र आप व्यस्त हैं?' : 'क्या आप व्यस्त हैं?'));
  assert.equal(same, 'क्या आप व्यस्त हैं?'); // 부름말을 못 떼면 그냥 옮긴 말
});

test('한국어·일본어로 보낼 때: 말투를 모르는 말(영어 등)은 글말·낮춤으로 나왔을 때만 높임으로 다시', async () => {
  for (const my of LANGS.filter((l) => l !== 'ko')) {
    const g = google((q, sl, tl) => (tl === 'en' ? 'I went to see a movie yesterday.' : q.startsWith('Sir, ') ? '선생님, 저는 어제 영화를 보러 갔습니다.' : '어제 영화를 보러 갔다.'));
    const s = run(my, g.http);
    const ko = { id: 'ko', mt: 'ko' };
    const out = (await s.peek('koreanToLang')(PLAIN[my], ko)).thai;
    assert.equal(out, '저는 어제 영화를 보러 갔습니다.', my);
    const g2 = google((q, sl, tl) => (tl === 'en' ? 'x' : '저는 어제 영화를 봤어요.'));
    const s2 = run(my, g2.http);
    assert.equal((await s2.peek('koreanToLang')(PLAIN[my], ko)).thai, '저는 어제 영화를 봤어요.', my);
  }
});

test('내 성별(여자): 어느 언어로 써도 여자 말로, 상대(you)가 든 말·묻는 말·남자는 그냥', async () => {
  for (const my of LANGS.filter((l) => l !== 'es')) {
    const mock = (en) => google((q, sl, tl) => (tl === 'en' ? en : /^\((?:Woman|여자)\) /.test(q) ? '(Mujer) Estoy cansada.' : 'Estoy cansado.'));
    let g = mock('I am tired.');
    let s = run(my, g.http, { chatParticle: 'ค่ะ' });
    assert.equal((await s.peek('koreanToLang')(PLAIN[my], lang(s, 'es'))).thai, 'Estoy cansada.', my);
    g = mock('I am tired.');
    s = run(my, g.http, { chatParticle: 'ครับ' });
    assert.equal((await s.peek('koreanToLang')(PLAIN[my], lang(s, 'es'))).thai, 'Estoy cansado.', my);
    if (my === 'ko' || my === 'en') continue; // 한국어는 '너·당신' 을 본다(speech.test.js), 영어는 아래에서
    g = mock('Are you tired');
    s = run(my, g.http, { chatParticle: 'ค่ะ' });
    assert.equal((await s.peek('koreanToLang')(PLAIN[my], lang(s, 'es'))).thai, 'Estoy cansado.', my);
  }
  const g = google((q) => (/^\(Woman\) /.test(q) ? '(Mujer) x' : 'Estás cansado.'));
  const s = run('en', g.http, { chatParticle: 'ค่ะ' });
  assert.equal((await s.peek('koreanToLang')('You are tired.', lang(s, 'es'))).thai, 'Estás cansado.');
});

test('여자 말투 표(glossaryF): 여자가 쓴 말도 찾고, 여자가 보내는 말은 여자 값으로', async () => {
  const cfg = { ...base, receive: {}, languages: base.languages.map((l) => ({ ...l, ...(l.glossaryF ? { glossaryF: `glossary-${l.id}-f.txt` } : {}) })) };
  const H = '# === 한국어기초사전 끝 — 아래는 직접 고른 말 ===\n', F = '# === 여자 말투 — 아래는 직접 고른 말 ===\n';
  const files = { 'glossary-es.txt': `${H}피곤해=estoy cansado\n`, 'glossary-es-f.txt': `${F}피곤해=estoy cansada\n`, 'glossary-ru.txt': `${H}피곤해=я устал\n`, 'glossary-ru-f.txt': `${F}피곤해=я устала\n`, 'glossary-ja.txt': `${H}피곤해=疲れた\n` };
  const go = async (my, text, to, p) => {
    const s = run(my, google(() => 'MT').http, { chatParticle: p }, JSON.stringify(cfg), { glossaryFiles: files });
    return (await s.peek('koreanToLang')(text, lang(s, to))).thai;
  };
  assert.equal(await go('es', 'Estoy cansada', 'ru', 'ค่ะ'), 'я устала');
  assert.equal(await go('es', 'Estoy cansado', 'ru', 'ครับ'), 'я устал');
  assert.equal(await go('ja', '疲れた', 'es', 'ค่ะ'), 'estoy cansada');
  assert.equal(await go('ja', '疲れた', 'es', 'ครับ'), 'estoy cansado');
  assert.equal(await go('ru', 'я устала', 'ja', 'ครับ'), '疲れた');
});

test('웃음·꾸밈: 어느 언어로 써도 떼고 옮긴 뒤 그 언어 웃음으로', async () => {
  for (const my of LANGS) {
    const to = my === 'es' ? 'pt' : 'es';
    const laugh = to === 'es' ? 'jajaja' : 'kkkk';
    const g = google((q) => `MT(${q})`);
    const s = run(my, g.http);
    const f = async (t) => (await s.peek('koreanToLang')(t, lang(s, to))).thai;
    assert.equal(await f(LOL[my]), laugh, my);
    assert.equal(await f(`${PLAIN[my]} ${LOL[my]}`), `MT(${PLAIN[my]}) ${laugh}`, my);
    assert.equal(await f(`${LOL[my]} ${PLAIN[my]}`), `${laugh} MT(${PLAIN[my]})`, my);
    assert.equal(await f(`${PLAIN[my]} 😊`), `MT(${PLAIN[my]}) 😊`, my);
    // 쇼핑 검색어는 손대지 않는다
    assert.match((await s.peek('koreanToLang')(`${PLAIN[my]} ${LOL[my]}`, lang(s, to), { shop: true })).thai, /^MT\(/, my);
    assert.ok(s.peek('chatMine')(LOL[my], to), my); // 웃음뿐인 말도 메신저에서 바꿔 보낸다
  }
  // 값·번호 뒤의 555 는 웃음이 아니다
  const s = run('th', google((q) => `MT(${q})`).http);
  assert.equal((await s.peek('koreanToLang')('ราคา 555', lang(s, 'es'))).thai, 'MT(ราคา 555)');
  assert.equal(s.peek('chatMine')('ok', 'es'), false);
});

test('태국어 끝말: 어느 언어로 써도 높임이면 내 성별로, 반말이면 떼고, 모르면 번역이 붙였을 때만', async () => {
  for (const my of LANGS.filter((l) => l !== 'ko' && l !== 'th')) {
    const send = async (line, p, th) => {
      const s = run(my, google((q, sl, tl) => (tl === 'en' ? 'x' : th)).http, { chatParticle: p });
      return (await s.peek('chatKoreanToThai')(line)).thai;
    };
    const [p, c] = SAY[my];
    const ask = /[?？؟]\s*$/;
    if (p) {
      assert.equal(await send(p, 'ครับ', 'ยุ่งไหม'), 'ยุ่งไหมครับ', my);
      assert.equal(await send(p, 'ค่ะ', 'ยุ่งไหมครับ'), ask.test(p) ? 'ยุ่งไหมคะ' : 'ยุ่งไหมค่ะ', my);
    }
    if (c) assert.equal(await send(c, 'ครับ', 'ยุ่งไหมคะ'), 'ยุ่งไหม', my);
    assert.equal(await send(PLAIN[my], 'ครับ', 'รถไฟมาถึงแปดโมง'), 'รถไฟมาถึงแปดโมง', my);
    assert.equal(await send(PLAIN[my], 'ค่ะ', 'รถไฟมาถึงแปดโมงครับ'), 'รถไฟมาถึงแปดโมงค่ะ', my);
    // 줄마다, 웃음은 끝말 뒤에
    if (p) assert.equal(await send(`${p}\n${PLAIN[my]} ${LOL[my]}`, 'ครับ', 'x'), 'xครับ\nx 555', my);
  }
});

test('부름말 떼기: 여는 부호는 남기고, 앞뒤에 다 붙은 것도, 못 떼면 빈 말', () => {
  const f = run('en').peek('stripVocative');
  assert.equal(f('¡Oye amigo, ven aquí!', ['Oye amigo']), '¡Ven aquí!');
  assert.equal(f('¡Oye amigo! ¿Comiste?', ['Oye amigo']), '¿Comiste?');
  assert.equal(f('Señor, ¿está ocupado?', ['Señor']), '¿Está ocupado?');
  assert.equal(f('Сэр, вы заняты, сэр?', ['Сэр']), 'Вы заняты?');
  assert.equal(f('„Sir, ich bin da.“', ['Sir']), '„Ich bin da.“');
  assert.equal(f('선생님, 선생님, 질문이 있어요.', ['선생님']), '선생님, 질문이 있어요.'); // 내가 쓴 부름말은 남는다
  assert.equal(f('Ich bin da.', ['Sir']), '');
  assert.equal(f('Señor.', ['Señor']), '');
});

test('영어 앞에 신호를 붙일 때: 흔한 말만 소문자로, 이름·I 는 그대로', () => {
  const f = run('en').peek('enLead');
  for (const [a, b] of [['Are you busy?', 'are you busy?'], ['I am here.', 'I am here.'], ["I'm here.", "I'm here."], ['Minsu came.', 'Minsu came.'], ["What's up?", "what's up?"], ['Thailand is hot.', 'Thailand is hot.'], ['Please wait.', 'please wait.']]) assert.equal(f(a), b);
});
