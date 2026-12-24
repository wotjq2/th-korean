// 번역 도우미의 메뉴·알림 글(2026-12-15): 확장의 창·페이지와 같은 화면 글 표(단어장 저장소 ui-<언어>.txt)를 쓴다.
// 도우미(C#)는 엔진에 표를 달라고 하고(op uiTable), 글을 스크립트와 같은 자리에서 끊어 찾는다.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { ROOT } = require('./lib/load');

const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

// 엔진을 임시 폴더에서 띄워 한 가지만 묻는다
function ask(req, env) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'helper-ui-'));
  fs.copyFileSync(path.join(ROOT, 'line-helper/engine.js'), path.join(dir, 'engine.js'));
  const p = spawn(process.execPath, ['-r', path.join(__dirname, 'lib/engine-net.js'), path.join(dir, 'engine.js')], {
    env: { ...process.env, TH_KOREAN_SRC: path.join(ROOT, 'th-korean.user.js'), ...env },
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => p.kill(), 20000);
    let out = '';
    let got = null;
    p.stdout.setEncoding('utf8');
    p.stdout.on('data', (d) => {
      out += d;
      for (const line of out.split('\n').slice(0, -1)) {
        const r = JSON.parse(line);
        if (r.id === 1 && !got) {
          got = r;
          p.stdin.end();
          setTimeout(() => p.kill(), 2000).unref();
        }
      }
    });
    p.once('exit', () => {
      clearTimeout(t);
      fs.rmSync(dir, { recursive: true, force: true });
      if (got) resolve(got);
      else reject(new Error('엔진 답 없음'));
    });
    p.stdin.write(JSON.stringify({ id: 1, ...req }) + '\n');
  });
}

test('엔진 uiTable: 화면 글 표를 { 빈칸 없앤 한국어: 내 언어 } 로 준다', async () => {
  const r = await ask({ op: 'uiTable', lang: 'es', text: '' }, { ENGINE_UI: '# 화면 글\n새 판 확인=Buscar actualizaciones\n끝내기=Salir\n' });
  assert.equal(r.ok, true, r.err);
  assert.deepEqual(JSON.parse(r.out), { 새판확인: 'Buscar actualizaciones', 끝내기: 'Salir' });
});

test('엔진 uiTable: 표가 없거나 내 언어가 한국어면 실패로 답한다(도우미는 저장해 둔 표·구글로)', async () => {
  assert.equal((await ask({ op: 'uiTable', lang: 'es', text: '' }, {})).ok, false);
  assert.equal((await ask({ op: 'uiTable', lang: 'ko', text: '' }, { ENGINE_UI: '끝내기=Salir\n' })).ok, false);
});

test('도우미가 글을 끊는 자리는 스크립트(UI_RUN)와 같다 — 다르면 표에서 못 찾는다', () => {
  const js = /const UI_RUN = \/(.+)\/g;/.exec(read('th-korean.user.js'));
  const cs = /static readonly Regex Run = new Regex\("(.+)"\);/.exec(read('line-helper/LineHelper.cs'));
  assert.ok(js && cs, 'UI_RUN·Run 을 찾음');
  const csPattern = cs[1].replace(/\\(["\\])/g, '$1').replace('<>{}\\[\\]|', '<>{}[\\]|'); // C# 글자 이스케이프를 풀고, [ 앞의 \ 만 다르다
  assert.equal(csPattern, js[1]);
});

test('설치 창은 언어와 상관없이 "설치 끝!" 과 "Installation complete!" 를 둘 다 보여 준다(설정 창 안내와 같은 말)', () => {
  const ps = read('line-helper/install.ps1');
  assert.match(ps, /Write-Host '설치 끝! · Installation complete!'/);
  assert.match(read('th-korean.user.js'), /파란 창에 "설치 끝!" 이 나오면/);
});

// ---- 30개 언어는 모두 평등하다(사용자 2026-12-23: 아직 메뉴에 태국어만 부각되는 곳이 있습니다) ----
const cfgLangs = JSON.parse(read('config.json')).languages;
const LANG_NAMES = [...new Set(cfgLangs.map((l) => l.name.replace(/\(.*/, '')))];
// 글에 언어 이름이 하나라도 있으면 돌려준다
const namesIn = (text) => LANG_NAMES.filter((n) => text.includes(n));
const noComments = (s) => s.replace(/^\s*\/\/.*$/gm, '').replace(/([;{},)])\s*\/\/ .*$/gm, '$1');

test('도우미의 기본 언어 목록은 config.json 과 같은 30개·같은 차례', () => {
  const cs = read('line-helper/ChromeLink.cs');
  const a = cs.indexOf('DefaultLangs = {');
  const list = [...cs.slice(a, cs.indexOf('\n    };', a)).matchAll(/new\[\] \{ "([^"]+)", "([^"]+)", "([^"]+)" \}/g)].map((m) => m.slice(1, 4));
  assert.deepEqual(list, cfgLangs.map((l) => [l.id, l.label, l.name]));
  assert.equal(list.length, 30);
});

test('도우미의 트레이 메뉴는 어느 언어의 이름도 따로 대지 않는다(언어 칸은 목록에서 만든다)', () => {
  const cs = read('line-helper/LineHelper.cs');
  const a = cs.indexOf('public static void RefreshTray()');
  const menu = noComments(cs.slice(a, cs.indexOf('const string RunKey', a)));
  assert.ok(menu.length > 3000);
  const texts = [...menu.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]).join('\n');
  assert.deepEqual(namesIn(texts).filter((n) => n !== '한국어'), []);
});

test('설정 창·확장 창의 글은 어느 언어의 이름도 따로 대지 않는다', () => {
  const js = read('th-korean.user.js');
  const a = js.indexOf('panel.innerHTML = `');
  const html = js.slice(a, js.indexOf('`;', a));
  assert.ok(html.length > 5000);
  assert.deepEqual(namesIn(html), []);
  assert.doesNotMatch(html.replace(/value="[^"]*"/g, ''), /[ก-๛]|태국/);
  assert.deepEqual(namesIn(read('extension/src/popup.html')), []);
});

test('도우미의 아이콘은 확장 아이콘과 같은 그림', () => {
  const cs = read('line-helper/LineHelper.cs');
  for (const n of [16, 32]) {
    const a = cs.indexOf(`const string Icon${n} = `);
    const b64 = [...cs.slice(a, cs.indexOf(';', a)).matchAll(/"([^"]+)"/g)].map((m) => m[1]).join('');
    assert.equal(b64, fs.readFileSync(path.join(ROOT, `extension/icons/icon${n}.png`)).toString('base64'), `icon${n}`);
  }
});

test('글자만으로 내 말인지 모르는 언어의 목록은 도우미와 스크립트가 같다(일본어·중국어, 아랍어·우르두어, 힌디어·마라티어, 러시아어·몽골어)', () => {
  const cs = fs.readFileSync(path.join(ROOT, 'line-helper', 'LineHelper.cs'), 'utf8');
  const list = /SharedCode = new Regex\("\^\(([a-z|]+)\)/.exec(cs)[1].split('|');
  assert.deepEqual([...list].sort(), ['ar', 'hi', 'ja', 'mn', 'mr', 'ru', 'ur', 'yue', 'zh']);
  // 도우미의 글자 표에 31개 언어 가운데 로마자가 아닌 언어가 모두 있다(몽골어가 빠져 있었다)
  const body = /public static Regex ScriptOf[\s\S]*?default: return null;/.exec(cs)[0];
  for (const l of ['ko', 'th', 'ja', 'zh', 'yue', 'ar', 'ur', 'he', 'hi', 'mr', 'bn', 'te', 'ta', 'ru', 'mn', 'km', 'lo', 'my']) assert.match(body, new RegExp(`case "${l}":`), l);
  // 스크립트: 같은 글자로 쓴 다른 언어의 말을 내 말로 보지 않는다(자세한 시험은 same-script.test.js)
  const js = fs.readFileSync(path.join(ROOT, 'th-korean.user.js'), 'utf8');
  assert.match(js, /if \(MY2 === 'ja'\)[^\n]*chatHanLang/);
  assert.match(js, /if \(MY2 === 'zh' \|\| MY2 === 'yue'\)/);
  assert.match(js, /\^\(ar\|ur\|hi\|mr\|ru\|mn\)\$/);
});
