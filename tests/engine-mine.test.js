// 번역 도우미(LINE·실시간 자막·화면 번역)가 31개 언어 사용자 모두에게 같은 일을 하는지(2026-12-24, 사용자: "30개국 모든 언어가 동등해야 합니다").
// 전에는 태국어 사용자의 LINE 말풍선·실시간 자막이 늘 '번역 결과가 비어 있습니다' 로 끝났고, 같은 글자를 쓰는 언어(일본어 사용자의
// 중국어, 우르두어 사용자의 아랍어 …)는 '이미 내 말' 로 보아 옮기지 않았다. 엔진을 임시 폴더에서 진짜로 띄운다(인터넷은 가짜 표).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process');
const { ROOT } = require('./lib/load');
const SCRIPT = process.env.TEST_SCRIPT ? path.resolve(process.env.TEST_SCRIPT) : path.join(ROOT, 'th-korean.user.js');
const CONFIG = fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8');

// 말 하나를 언어마다. [내 말, 남에게서 받은 말로 쓸 때]
const SAY = {
  ko: '내일 회사에서 만나요', en: 'See you at the office tomorrow', ja: '明日、会社で会いましょう', 'zh-CN': '我们明天在公司见面吧', 'zh-TW': '我們明天在公司見面吧', yue: '我哋聽日喺公司見啦',
  th: 'พรุ่งนี้เจอกันที่บริษัทนะ', lo: 'ມື້ອື່ນພົບກັນຢູ່ບໍລິສັດ', km: 'ស្អែកជួបគ្នានៅក្រុមហ៊ុន', my: 'မနက်ဖြန် ကုမ္ပဏီမှာ တွေ့မယ်', vi: 'Ngày mai gặp nhau ở công ty', id: 'Besok kita bertemu di kantor', ms: 'Esok kita jumpa di pejabat',
  tl: 'Magkita tayo bukas sa opisina', hi: 'हम कल दफ़्तर में मिलेंगे, ठीक है', mr: 'आपण उद्या ऑफिसमध्ये भेटू', bn: 'কাল অফিসে দেখা হবে', ta: 'நாளை அலுவலகத்தில் சந்திப்போம்', te: 'రేపు ఆఫీసులో కలుద్దాం',
  ur: 'کل دفتر میں ملتے ہیں', ar: 'سنلتقي غدا في الشركة إن شاء الله', he: 'ניפגש מחר במשרד', tr: 'Yarın ofiste görüşürüz', ru: 'Завтра встретимся в офисе, хорошо', mn: 'Маргааш оффис дээр уулзъя',
  de: 'Wir sehen uns morgen im Büro', fr: 'On se voit demain au bureau', es: 'Nos vemos mañana en la oficina', it: 'Ci vediamo domani in ufficio', pt: 'Nos vemos amanhã no escritório', pl: 'Spotkamy się jutro w biurze',
};
const TABLE = {};
for (const [l, t] of Object.entries(SAY)) TABLE[t] = { lang: l === 'tl' ? 'fil' : l, ...SAY };
TABLE['恭喜發財'] = { lang: 'zh-TW', ja: '明けましておめでとうございます' };
TABLE['了解承知'] = { lang: 'ja', ja: '了解承知' };
for (const t of ['ok', 'No']) TABLE[t] = { lang: 'en' };

function engine(my) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'engine-mine-'));
  fs.mkdirSync(path.join(dir, 'data'));
  fs.writeFileSync(path.join(dir, 'data', 'mylang.txt'), my);
  fs.writeFileSync(path.join(dir, 'data', 'store.json'), JSON.stringify({ remoteConfig: { text: JSON.stringify({ ...JSON.parse(CONFIG), receive: {}, learn: {} }), at: Date.now() } }));
  fs.copyFileSync(process.env.TEST_ENGINE ? path.resolve(process.env.TEST_ENGINE) : path.join(ROOT, 'line-helper/engine.js'), path.join(dir, 'engine.js'));
  const asked = path.join(dir, 'asked.json');
  const p = spawn(process.execPath, ['-r', path.join(__dirname, 'lib/engine-net.js'), path.join(dir, 'engine.js')],
    { env: { ...process.env, TH_KOREAN_SRC: SCRIPT, ENGINE_TABLE: JSON.stringify(TABLE), ENGINE_ASKED: asked }, stdio: ['pipe', 'pipe', 'pipe'] });
  let out = '', err = '', next = 0;
  const wait = new Map();
  p.stdout.setEncoding('utf8').on('data', (d) => { out += d; let i; while ((i = out.indexOf('\n')) >= 0) { const r = JSON.parse(out.slice(0, i)); out = out.slice(i + 1); const w = wait.get(r.id); if (w) w(r); } });
  p.stderr.setEncoding('utf8').on('data', (d) => (err += d));
  const call = (op, lang, text) => new Promise((resolve, reject) => {
    const id = ++next, t = setTimeout(() => reject(new Error(`답 없음(${op}): ${err.slice(-400)}`)), 25000);
    wait.set(id, (r) => { clearTimeout(t); wait.delete(id); resolve(r); });
    p.stdin.write(JSON.stringify({ id, op, lang, text }) + '\n');
  });
  const stop = () => new Promise((resolve) => { p.once('exit', () => { fs.rmSync(dir, { recursive: true, force: true }); resolve(); }); p.stdin.end(); setTimeout(() => p.kill(), 3000).unref(); });
  return { call, stop, asked: () => (fs.existsSync(asked) ? JSON.parse(fs.readFileSync(asked, 'utf8')) : []) };
}
const LATIN = new Set(['en', 'vi', 'id', 'ms', 'tl', 'tr', 'de', 'fr', 'es', 'it', 'pt', 'pl']);
const readable = (S, to) => /^zh/.test(S) && /^(zh|yue)/.test(to);

// 언어마다 엔진 하나 — 넷씩 나란히
test('LINE 말풍선·실시간 자막·보내기: 31개 언어 사용자마다 30개 언어', { timeout: 240000 }, async () => {
  const mine = Object.keys(SAY), bad = [];
  let at = 0;
  await Promise.all(Array.from({ length: 5 }, async () => {
    while (at < mine.length) {
      const my = mine[at++], e = engine(my);
      try {
        for (const S of mine) {
          const r = await e.call('ko', S === 'zh-CN' ? 'zh' : S, SAY[S]);
          const want = S === my || readable(S, my) ? SAY[S] : SAY[my];
          if (S !== my && readable(S, my)) continue; // 간체 ↔ 번체 — 글자만 바뀌어 와도 그대로 와도 읽힌다
          if (!(r.ok && r.out === want)) bad.push(`받기 ${S} → ${my}: ${r.ok ? r.out : r.err}`);
          if (S === 'th' || S === 'en' || S === 'ja' || S === 'ar') { const c = await e.call('caption', '', SAY[S]); if (!(c.ok && c.out === want)) bad.push(`자막 ${S} → ${my}: ${c.ok ? c.out : c.err}`); }
        }
        // 내 말(글자로 알 수 있는 언어)은 구글에 묻지도 않는다
        if (!LATIN.has(my) && my !== 'ko' && e.asked().filter((q) => q === SAY[my]).length) bad.push(`${my}: 제 말을 구글에 물었다`);
        const to = my === 'en' ? 'es' : 'en';
        const t = await e.call('to', to, SAY[my]);
        if (!(t.ok && t.out === SAY[to])) bad.push(`보내기 ${my} → ${to}: ${t.ok ? t.out : t.err}`);
        if (LATIN.has(my)) for (const w of ['ok', 'No']) { const o = await e.call('to', to, w); if (!(o.ok && o.out === w)) bad.push(`보내기 ${my} '${w}': ${o.err}`); }
      } finally { await e.stop(); }
    }
  }));
  assert.deepEqual(bad, []);
});

test('글자로 모르는 짧은 한자말: 구글이 알아본 언어로 — 중국어면 옮기고 일본어면 그대로', async () => {
  const e = engine('ja');
  try {
    assert.equal((await e.call('ko', '', '恭喜發財')).out, '明けましておめでとうございます');
    assert.equal((await e.call('ko', '', '了解承知')).out, '了解承知');
    assert.equal((await e.call('ko', '', `${SAY['zh-CN']}\n${SAY.ja}`)).out, `${SAY.ja}\n${SAY.ja}`);
  } finally { await e.stop(); }
});

test('화면 번역: 같은 글자를 쓰는 다른 언어의 줄도 옮기고 내 말 줄은 덮지 않는다', async () => {
  const items = (l) => JSON.stringify(l.map((t) => ({ t, w: true, n: 1 })));
  for (const [my, other] of [['ja', 'zh-CN'], ['ar', 'ur'], ['mr', 'hi'], ['mn', 'ru'], ['th', 'ko'], ['en', 'ko'], ['ko', 'ja']]) {
    const e = engine(my);
    try {
      const r = await e.call('screen', 'auto', items([SAY[other], SAY[my]]));
      assert.equal(r.ok, true, r.err);
      const o = JSON.parse(r.out);
      assert.equal(o[0].k, SAY[my], `${other} → ${my}`);
      assert.equal(o[1].k, '', `${my} 의 제 말`);
    } finally { await e.stop(); }
  }
});
