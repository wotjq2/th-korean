// 배운 말 표(1.38.2): 사람 자막과 구글을 견줘 PC 에서 배운 '표현'(.dev-tools/learn)을 config.json learn[내 언어][원문 언어] = 용어집
// 저장소 파일로. '岳父|시아버지=장인어른' 은 번역의 틀린 말을 바꾸고(조사도 맞춘다), '受之有愧=不配' 는 구글에 묻기 전에 원문을 바꾼다.
// 2026-12-11 사용자: "모든 30개 언어가 동일하게 적용되야 합니다."
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load, ROOT } = require('./lib/load');

const base = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));
const LANGS = base.languages.map((l) => l.id);
const learn = { ko: Object.fromEntries(LANGS.map((l) => [l, `learn-${l}-ko.txt`])) };
const config = JSON.stringify({ ...base, receive: {}, subPrep: {}, learn });
// 구글 가짜: 물은 글 그대로 asked 에 남기고 정해 둔 한국어를 준다
function make(files, answers, opt = {}) {
  const asked = [];
  const s = load({
    config: opt.config || config, glossaryFiles: files, myLang: opt.myLang,
    http: (url, o) => {
      if (!/translate\.googleapis\.com/.test(url)) return undefined;
      const u = new URL(url);
      const body = new URLSearchParams(typeof o.data === 'string' ? o.data : '');
      const qs = [...u.searchParams.getAll('q'), ...body.getAll('q')];
      asked.push(...qs);
      const out = qs.map((q) => answers[q] || '모름');
      return u.pathname.endsWith('/t') ? JSON.stringify(out.map((x) => [x, 'zh-CN'])) : JSON.stringify([[[out[0], qs[0]]], null, 'zh-CN']);
    },
  });
  return { s, asked };
}
const ZH = { 'learn-zh-ko.txt': '# 배운 말\n岳父|시아버지=장인어른\n岳父母=妻子的父母\n受之有愧=不配\n女婿|사위=형\n' };

test('번역의 틀린 말 → 맞는 말, 조사도 맞춘다', async () => {
  const { s } = make(ZH, { 我岳父来了: '시아버지가 왔어요', 岳父和岳父的车: '시아버지와 시아버지의 차', 他是岳父: '그는 시아버지예요', 叫岳父: '시아버지를 불러요', 女婿走了: '사위로 갔어요' });
  const hs = s.peek('hsTranslate');
  assert.equal(await hs('我岳父来了', 'zh-CN'), '장인어른이 왔어요');
  assert.equal(await hs('岳父和岳父的车', 'zh-CN'), '장인어른과 장인어른의 차');
  assert.equal(await hs('他是岳父', 'zh-CN'), '그는 장인어른이에요');
  assert.equal(await hs('叫岳父', 'zh-CN'), '장인어른을 불러요');
  assert.equal(await hs('女婿走了', 'zh-CN'), '형으로 갔어요');
});

test('원문에 그 표현이 없으면 번역을 건드리지 않는다', async () => {
  const { s } = make(ZH, { 公公来了: '시아버지가 왔어요' });
  assert.equal(await s.peek('hsTranslate')('公公来了', 'zh-CN'), '시아버지가 왔어요');
});

test('다른 낱말 속의 글자는 바꾸지 않는다(시아버지님·우리시아버지)', async () => {
  const { s } = make(ZH, { 岳父一: '우리시아버지 시아버지들이 시아버지께서는' });
  assert.equal(await s.peek('hsTranslate')('岳父一', 'zh-CN'), '우리시아버지 장인어른들이 시아버지께서는');
});

test('구글에 묻기 전에 원문을 — 긴 표현이 먼저, 그 속의 짧은 표현은 그대로', async () => {
  const { s, asked } = make(ZH, { 我不配: '자격이 없어', 妻子的父母来了: '아내의 부모님이 왔어' });
  assert.equal(await s.peek('hsTranslate')('我受之有愧', 'zh-CN'), '자격이 없어');
  assert.equal(await s.peek('hsTranslate')('岳父母来了', 'zh-CN'), '아내의 부모님이 왔어');
  assert.deepEqual(asked, ['我不配', '妻子的父母来了']);
});

test('자막 파일·메신저 길(translateToKorean talk)과 태국어 길(learn)에도, 그냥 페이지 번역에는 쓰지 않는다', async () => {
  const { s } = make({ ...ZH, 'learn-th-ko.txt': 'พ่อตา|시아버지=장인어른\n' }, { 我岳父来了: '시아버지가 왔어', พ่อตามา: '시아버지가 왔어' });
  const tk = s.peek('translateToKorean');
  assert.deepEqual([...(await tk(['我岳父来了'], 'zh-CN', { talk: true }))], ['장인어른이 왔어']);
  assert.deepEqual([...(await tk(['พ่อตามา'], 'th', { learn: true }))], ['장인어른이 왔어']);
  assert.deepEqual([...(await tk(['我岳父来了'], 'zh-CN'))], ['시아버지가 왔어']); // 저장본은 구글 그대로
});

// 언어마다 '낱말'(W)이 든 줄과, 띄어 쓰는 글은 그 낱말이 더 긴 낱말의 일부인 줄
const SAMPLE = {
  th: ['พ่อตา', 'พ่อตามาแล้ว'], en: ['father-in-law', 'My Father-in-law came'], zh: ['岳父', '我岳父来了'], hi: ['ससुर', 'मेरे ससुर आए', 'ससुराल गए'], es: ['suegro', 'Mi suegro vino', 'mis suegros'],
  ar: ['حماي', 'جاء حماي', 'حمايتي'], fr: ['beau-père', 'Mon Beau-père est là'], bn: ['শ্বশুর', 'আমার শ্বশুর এসেছে', 'শ্বশুরবাড়ি'], pt: ['sogro', 'Meu sogro veio', 'sogros'], ru: ['тесть', 'Мой Тесть пришёл', 'тестью'],
  ur: ['سسر', 'میرے سسر آئے', 'سسرال'], id: ['mertua', 'Mertua saya datang', 'mertuaku'], de: ['schwiegervater', 'Mein Schwiegervater kam', 'Schwiegervaters'], ja: ['義父', '義父が来た'], mr: ['सासरे', 'माझे सासरे आले', 'सासरेबुवा'],
  te: ['మామ', 'మా మామ వచ్చారు', 'మామయ్య'], tr: ['kayınpeder', 'Benim kayınpeder geldi', 'kayınpederim'], ta: ['மாமனார்', 'என் மாமனார் வந்தார்', 'மாமனாரை'], yue: ['外父', '我外父嚟咗'], vi: ['bố vợ', 'Bố vợ tôi đến', 'bố vợt'],
  he: ['חמי', 'בא חמי', 'חמימה'], pl: ['teść', 'Mój teść przyszedł', 'teścia'], mn: ['хадам', 'Миний хадам ирлээ', 'хадамд'], 'zh-TW': ['岳父', '我岳父來了'], ms: ['mertua', 'Bapa mertua datang', 'mertuanya'],
  tl: ['biyenan', 'Dumating ang biyenan ko', 'biyenang'], km: ['ឪពុកក្មេក', 'ឪពុកក្មេកខ្ញុំមក'], lo: ['ພໍ່ເຖົ້າ', 'ພໍ່ເຖົ້າມາແລ້ວ'], my: ['ယောက္ခမ', 'ကျွန်တော့်ယောက္ခမလာတယ်'], it: ['suocero', 'Mio suocero è qui', 'suoceri'],
};
test('30개 언어 모두 같은 길로 쓴다', async () => {
  assert.equal(LANGS.length, 30);
  assert.deepEqual(Object.keys(SAMPLE).sort(), [...LANGS].sort());
  for (const l of LANGS) {
    const [w, line, inside] = SAMPLE[l];
    const files = { [`learn-${l}-ko.txt`]: `${w}|시아버지=장인어른\n` };
    const { s } = make(files, { [line]: '시아버지가 왔어', [inside]: '시아버지가 왔어' });
    const tk = s.peek('translateToKorean');
    assert.deepEqual([...(await tk([line], l, { talk: true }))], ['장인어른이 왔어'], `${l}: ${line}`);
    if (inside) assert.deepEqual([...(await tk([inside], l, { talk: true }))], ['시아버지가 왔어'], `${l} 낱말 속: ${inside}`);
  }
});

test('내 언어가 다르면(표가 없으면) 쓰지 않는다 · config 칸이 틀리면 버린다', async () => {
  const en = make(ZH, { 我岳父来了: 'father in law' }, { myLang: 'en' });
  assert.equal(await en.s.peek('hsTranslate')('我岳父来了', 'zh-CN'), 'father in law');
  const bad = JSON.stringify({ ...base, learn: { ko: { zh: '../x.txt', en: 'learn-en-ko.txt' } } });
  assert.deepEqual(JSON.parse(JSON.stringify(load({ config: bad }).peek('RC').learn)), { ko: { en: 'learn-en-ko.txt' } });
  assert.deepEqual(JSON.parse(JSON.stringify(load({ config: JSON.stringify({ ...base, learn: undefined }) }).peek('RC').learn)), {});
});

test("한국어를 넣어 묻기('医学院=>의대'): 답에 그 말이 살아 있을 때만, 아니면 원래 글로 — 화면 자막", async () => {
  const f = { 'learn-zh-ko.txt': '医学院=>의대\n岳父=>장인\n' };
  const { s, asked } = make(f, { 我考上医学院了: '의과대학에 합격했어요', '我考上의대了': '의대에 합격했어요', 我岳父来了: '시아버지가 왔어요', '我장인来了': '나 여기 있어요' });
  const hs = s.peek('hsTranslate');
  assert.equal(await hs('我考上医学院了', 'auto', 'zh-CN'), '의대에 합격했어요');
  assert.equal(await hs('我岳父来了', 'auto', 'zh-CN'), '시아버지가 왔어요'); // 문장을 잃었다 → 원래 글로
  const n = asked.length;
  assert.equal(await hs('我考上医学院了', 'auto', 'zh-CN'), '의대에 합격했어요');
  assert.equal(asked.length, n); // 둘 다 저장해 둔다
});

test("한국어를 넣어 묻기 — 자막 파일(묶음)도, 덜 옮긴 로마자가 남으면 쓰지 않는다", async () => {
  const f = { 'learn-en-ko.txt': 'med school=>의대\nfather-in-law=>장인어른\n' };
  const { s } = make(f, { 'I got into med school': '의과대학에 합격했어요', 'I got into 의대': '의대에 합격했어요', 'My father-in-law came': '시아버지가 왔어요', 'My 장인어른 came': 'My 장인어른 came here', 'Hi there': '안녕' });
  const tk = s.peek('translateToKorean');
  const o = { talk: true, lang: 'en' };
  assert.deepEqual([...(await tk(['I got into med school', 'Hi there', 'My father-in-law came'], 'auto', o))], ['의대에 합격했어요', '안녕', '시아버지가 왔어요']);
  assert.deepEqual([...(await tk(['I got into med school'], 'auto', o))], ['의대에 합격했어요']); // 저장본에서도
});

test('틀린 말 여럿, 님이 붙은 말', async () => {
  const { s } = make({ 'learn-zh-ko.txt': '局长|감독,이사=국장\n' }, { 局长来了: '감독님이 왔어요', 那个局长: '그 이사는' });
  assert.equal(await s.peek('hsTranslate')('局长来了', 'zh-CN'), '국장님이 왔어요');
  assert.equal(await s.peek('hsTranslate')('那个局长', 'zh-CN'), '그 국장은');
});

// 2026-12-11 찾음: 유튜브 자막은 구글에 언어를 알아보게 두어('auto') 글자만으로 모르는 언어(로마자·키릴·아랍·데바나가리)는
// 받는 말 표도 배운 말 표도 못 썼다. 자막의 언어(opt.lang)를 표를 고를 때 쓴다.
test('유튜브 자막 길(auto + 자막 언어): 30개 언어 모두 표를 쓴다', async () => {
  for (const l of LANGS) {
    const [w, line] = SAMPLE[l];
    const { s } = make({ [`learn-${l}-ko.txt`]: `${w}|시아버지=장인어른\n` }, { [line]: '시아버지가 왔어' });
    assert.deepEqual([...(await s.peek('translateToKorean')([line], 'auto', { talk: true, lang: l }))], ['장인어른이 왔어'], l);
  }
  const rc = JSON.stringify({ ...base, subPrep: {}, receive: { ko: { vi: 'receive-vi-ko.txt' } } });
  const { s } = make({ 'receive-vi-ko.txt': 'zzz chào=표에서 온 말\n' }, {}, { config: rc });
  assert.deepEqual([...(await s.peek('translateToKorean')(['zzz chào'], 'auto', { talk: true, lang: 'vi' }))], ['표에서 온 말']);
});

test('유튜브 자막 묶음(dubTranslateBatch)이 자막의 언어를 넘긴다 — 30개 언어 모두', async () => {
  for (const l of LANGS) {
    const [w, line] = SAMPLE[l];
    const { s } = make({ [`learn-${l}-ko.txt`]: `${w}|시아버지=장인어른\n` }, { [line]: '시아버지가 왔어' });
    const sents = [{ src: line }];
    await s.peek('dubTranslateBatch')({ lang: l.split('-')[0] === 'zh' ? 'zh' : l }, sents);
    assert.match(String(sents[0].ko), /장인어른이/, `${l}: ${sents[0].ko}`);
  }
});

test('하다가 붙은 말은 꼬리를 그대로, 번역에 맞는 말이 이미 있으면 건드리지 않는다', async () => {
  const { s } = make({ 'learn-zh-ko.txt': '自首|항복=자수\n神父|아버지=신부\n' }, { 他自首了吗: '그가 항복했습니까?', 神父我爸爸死了: '신부님, 우리 아버지가 돌아가셨어요', 你好神父: '안녕하세요 아버지' });
  const hs = s.peek('hsTranslate');
  assert.match(await hs('他自首了吗', 'zh-CN'), /^그가 자수했/);
  assert.equal(await hs('神父我爸爸死了', 'zh-CN'), '신부님, 우리 아버지가 돌아가셨어요');
  assert.equal(await hs('你好神父', 'zh-CN'), '안녕하세요 신부');
});

// 2026-12-11 사용자: "모든 언어는 공통으로 해야되 … 전 세계 다른 나라 언어를 모르는 사람을 위한 무료 공개 프로그램" — 내 언어가
// 한국어가 아니어도 똑같이. 구글은 거의 영어를 거쳐 옮겨 잘못이 모든 내 언어에서 같은 자리에 난다 → 헷갈리지 않는 영어를 넣어 묻는다.
const MY_LANGS = [.../const MY_LANGS = \[([^\]]*)\]/.exec(fs.readFileSync(path.join(ROOT, 'extension', 'src', 'popup.js'), 'utf8'))[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
const SRC = { ...SAMPLE, ko: ['장인', '우리 장인이 왔어', '장인정신'] };
const idOf = (my) => (my === 'zh-CN' ? 'zh' : my);
const ZH_ALL = ['zh', 'zh-TW', 'yue'];
const allCfg = (extra = {}) => JSON.stringify({ ...base, receive: {}, subPrep: {}, learn: { '*': Object.fromEntries(Object.keys(SRC).map((l) => [l, `learn-${l}.txt`])), ...extra } });

test('공통 표: 내 언어 31개 × 원문 31개 모두 같은 길로 쓴다', async () => {
  assert.equal(MY_LANGS.length, 31);
  assert.equal(Object.keys(SRC).length, 31);
  const files = Object.fromEntries(Object.entries(SRC).map(([l, [w]]) => [`learn-${l}.txt`, `${w}=>wife's father\n`]));
  let pairs = 0;
  for (const my of MY_LANGS) {
    const { s } = make(files, {}, { config: allCfg(), myLang: my });
    const now = s.peek('learnNow');
    for (const [l, [, line, inside]] of Object.entries(SRC)) {
      const got = await now(line, l);
      if (l === idOf(my) || (ZH_ALL.includes(l) && ZH_ALL.includes(idOf(my)))) {
        assert.equal(got, null, `${l} → ${my}`); // 같은 말·중국어끼리
        continue;
      }
      const q = got && got.put && got.put(line);
      assert.ok(q && q.includes("wife's father"), `${l} → ${my}: ${q}`);
      const good = my === 'en' ? "my wife's father came" : '123';
      assert.equal(got.kept(q, good), true, `${l} → ${my} 제대로 옮긴 답`);
      assert.equal(got.kept(q, my === 'en' ? 'father-in-law came' : "wife's father 123"), false, `${l} → ${my} 덜 옮긴 답`);
      if (inside) assert.equal(await now(inside, l), null, `${l} → ${my} 낱말 속: ${inside}`);
      pairs++;
    }
  }
  assert.equal(pairs, 31 * 31 - 31 - 6); // 같은 말 31 · 중국어끼리 6
});

test('공통 표: 화면 자막·유튜브 자막·메신저 길이 모든 내 언어에서 쓴다', async () => {
  for (const my of MY_LANGS.filter((m) => !ZH_ALL.includes(idOf(m)))) {
    const good = my === 'en' ? "my wife's father came" : '123';
    const ans = { 我岳父来了: '456', "我 wife's father 来了": good };
    const files = { 'learn-zh.txt': "岳父=>wife's father\n" };
    const a = make(files, ans, { config: allCfg(), myLang: my });
    assert.equal(await a.s.peek('hsTranslate')('我岳父来了', 'zh-CN'), good, my);
    const b = make(files, ans, { config: allCfg(), myLang: my });
    const sents = [{ src: '我岳父来了' }];
    await b.s.peek('dubTranslateBatch')({ lang: 'zh' }, sents);
    assert.equal(sents[0].ko, good, my);
    const c = make(files, ans, { config: allCfg(), myLang: my });
    assert.deepEqual([...(await c.s.peek('translateToKorean')(['我岳父来了'], 'auto', { talk: true }))], [good], my);
  }
});

test('공통 표: 느낌표 뒤의 내 언어에서는 쓰지 않고, 내 언어의 표가 이긴다', async () => {
  const files = { 'learn-zh.txt': "少校=>army major !th,ja\n岳父=>wife's father\n岳父大人|틀림=맞음\n", 'learn-zh-ko.txt': '岳父|시아버지=장인어른\n' };
  const cfg = allCfg({ ko: { zh: 'learn-zh-ko.txt' } });
  const now = async (my, t) => make(files, {}, { config: cfg, myLang: my }).s.peek('learnNow')(t, 'zh-CN');
  assert.equal(await now('th', '少校来了'), null);
  assert.equal(await now('ja', '少校来了'), null);
  assert.equal((await now('vi', '少校来了')).put('少校来了'), ' army major 来了');
  const ko = await now('ko', '我岳父来了');
  assert.equal(ko.put, null);
  assert.equal(ko.post('시아버지가 왔어'), '장인어른이 왔어');
  assert.ok((await now('ko', '少校来了')).put); // 내 언어의 표에 없는 말은 공통 표로
  assert.equal((await now('en', '岳父大人')).post('틀림'), '틀림'); // 공통 표의 '틀린 말|맞는 말' 줄은 버린다
});

test('내 언어의 표 — 한국어가 아닌 내 언어도: 낱말째, 큰 글자 그대로, 맞는 말이 있으면 그대로, 번체 사용자는 번체 표', async () => {
  const files = { 'a.txt': '虫子|bug=insect\n医学院=>med school\n', 'b.txt': '虫子|バグ=虫\n', 'c.txt': 'bug|錯誤=蟲\n', 'd.txt': 'bug|错误=虫\n' };
  const cfg = JSON.stringify({ ...base, subPrep: {}, receive: {}, learn: { en: { zh: 'a.txt' }, ja: { zh: 'b.txt' }, 'zh-TW': { en: 'c.txt' }, zh: { en: 'd.txt' } } });
  const now = async (my, t, l) => make(files, {}, { config: cfg, myLang: my }).s.peek('learnNow')(t, l);
  const en = await now('en', '虫子', 'zh-CN');
  assert.equal(en.post('Bug! A bug in the debugging room'), 'Insect! A insect in the debugging room');
  assert.equal(en.post('an insect, not a bug'), 'an insect, not a bug');
  const med = await now('en', '医学院', 'zh-CN');
  assert.equal(med.kept(med.put('医学院'), 'I got into med school'), true); // 로마자를 쓰는 내 언어에서는 로마자가 흠이 아니다
  assert.equal((await now('ja', '虫子', 'zh-CN')).post('部屋にバグがいる'), '部屋に虫がいる');
  assert.equal((await now('zh-TW', 'a bug', 'en')).post('錯誤'), '蟲');
  assert.equal((await now('zh-CN', 'a bug', 'en')).post('错误'), '虫');
});

// 자동 학습기(.dev-tools/autolearn — 31개 언어의 모든 방향을 같은 방법으로)가 만드는 learn-<원문>-<내 언어>.txt 꼴 그대로
test('자동 학습기 표: 베트남어를 보는 독일어 사용자, 한국어를 보는 일본어 사용자 — 한국어도 원문 언어 중 하나', async () => {
  const files = {
    'learn-vi-de.txt': '# 배운 말 표(vi → de)\ncoi nào=>Komm\nlily|Lilie=Lily\nthân chủ|Kunden=Mandanten\n',
    'learn-ko-ja.txt': '# 배운 말 표(ko → ja)\n장인어른|義父=岳父\n',
  };
  const cfg = JSON.stringify({ ...base, subPrep: {}, receive: {}, learn: { de: { vi: 'learn-vi-de.txt' }, ja: { ko: 'learn-ko-ja.txt' } } });
  const now = async (my, t, l) => make(files, {}, { config: cfg, myLang: my }).s.peek('learnNow')(t, l);
  const come = await now('de', 'coi nào, ted.', 'vi');
  assert.equal(come.put('coi nào, ted.'), 'Komm, ted.');
  assert.equal((await now('de', 'lily, chào con.', 'vi')).post('Lilie, hallo Kind.'), 'Lily, hallo Kind.');
  assert.equal((await now('de', 'thân chủ của tôi', 'vi')).post('Meine Kunden'), 'Meine Mandanten');
  assert.equal(await now('fr', 'coi nào, ted.', 'vi'), null); // 프랑스어 사용자에게는 독일어 표를 쓰지 않는다
  assert.equal((await now('ja', '장인어른이 오셨어요', 'ko')).post('義父が来ました'), '岳父が来ました');
});

test('쓰던 중에 내 언어를 바꾸면 새 내 언어의 규칙으로(같은 파일이라도)', async () => {
  const { s } = make({ 'learn-zh.txt': '少校=>army major !th\n' }, {}, { config: allCfg(), myLang: 'vi' });
  for (let i = 0; i < 2; i++) assert.ok(await s.peek('learnNow')('少校来了', 'zh-CN')); // 처음 한 번은 받으면서 새로 만든다
  s.peek("MY = 'th', MY_KO = false, MY2 = 'th'");
  assert.equal(await s.peek('learnNow')('少校来了', 'zh-CN'), null);
});

// 2026-12-11 찾음: 내 언어를 앞 두 글자(zh)로 찾아, 번체 중국어 사용자에게 간체 용어집의 말이 나왔다.
test('문장 용어집: 번체 중국어 사용자에게는 번체로, 간체 사용자에게는 간체로', async () => {
  const CUR = '# === 한국어기초사전 끝 — 아래는 직접 고른 말 ===\n';
  const files = { 'glossary-en.txt': CUR + '오랜만이야=Long time no see\n', 'glossary-zh.txt': CUR + '오랜만이야=好久不见\n', 'glossary-zh-TW.txt': CUR + '오랜만이야=好久不見\n' };
  for (const [my, want] of [['zh-CN', '好久不见'], ['zh-TW', '好久不見'], ['ko', '오랜만이야']]) {
    const s = load({ config: base, glossaryFiles: files, myLang: my });
    assert.equal(await s.peek('phraseMineNow')('Long time no see', 'en'), want, my);
  }
});

test('한국어를 넣어 묻기: 그냥 물은 답에 이미 그 말이 있으면 그 답을 쓴다', async () => {
  const f = { 'learn-zh-ko.txt': '医学院=>의대\n' };
  const a = { 我考上医学院了: '의대에 붙었어요', '我考上의대了': '의대에 합격했어요' };
  assert.equal(await make(f, a).s.peek('hsTranslate')('我考上医学院了', 'zh-CN'), '의대에 붙었어요');
  assert.deepEqual([...(await make(f, a).s.peek('translateToKorean')(['我考上医学院了'], 'zh-CN', { talk: true }))], ['의대에 붙었어요']);
});
