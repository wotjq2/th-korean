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
