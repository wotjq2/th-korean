// 도구 막대의 '멀티 번역기' 단추 — 몽키 메뉴 대신 지금 탭의 번역 메뉴를 보여 주고, 설정을 옮긴다.

/* global chrome */

const GM_PREFIX = 'gm:';
// 내보낼 때 뺀다. 용어집 사본·번역 저장은 크고(몇 MB) 다시 받거나 다시 만들 수 있다.
// problemLog·recentTr = '문제 알리기' 기록(이 PC 의 일) — 다른 PC 로 옮기지 않는다.
const SKIP_EXPORT = new Set(['remoteGlossary', 'tmCache', 'ocrCache', 'problemLog', 'recentTr']);

const $ = (s) => document.querySelector(s);
const note = (t) => {
  $('#note').textContent = t;
};

$('#ver').textContent = chrome.runtime.getManifest().version;

// ---- 내 언어 (2026-11-05) ----
// 고른 언어(구글 번역 코드)를 gm:myLang 에 둔다 — 번역 스크립트(GM_getValue('myLang'))가 페이지를 열 때 읽고,
// background.js 가 번역 도우미에 넘긴다. 'ko' 면 예전과 똑같다.
const MY_LANGS = [
  'ko', 'th', 'en', 'zh-CN', 'zh-TW', 'ja', 'vi', 'id', 'ms', 'tl', 'km', 'lo', 'my', 'hi', 'bn', 'ur', 'ar',
  'he', 'tr', 'ru', 'mn', 'de', 'fr', 'es', 'pt', 'it', 'pl', 'ta', 'te', 'mr', 'yue',
];
// 크롬에 이름표가 없는 다섯 언어의 '그 언어로 쓴 이름'(1.39.2 — 예전에는 영어 이름만 보여 정작 그 나라 사람이 찾기 어려웠다)
const OWN_NAME = { mn: 'Монгол', yue: '粵語', lo: 'ລາວ', km: 'ខ្មែរ', my: 'မြန်မာ' };
const langNameIn = (code, inLang) => {
  try {
    return new Intl.DisplayNames([inLang], { type: 'language' }).of(code) || code;
  } catch {
    return code;
  }
};
let MY = 'ko';

const myLangReady = chrome.storage.local.get('gm:myLang').then((v) => {
  const cur = v['gm:myLang'];
  MY = typeof cur === 'string' && MY_LANGS.includes(cur) ? cur : 'ko';
  document.documentElement.lang = MY;
  document.documentElement.dir = /^(ar|he|ur)$/.test(MY) ? 'rtl' : 'ltr'; // 오른쪽에서 왼쪽으로 쓰는 언어(1.39.2)
  const sel = $('#lang');
  // 차례 = 지금 내 언어로 쓴 이름의 가나다·ABC 순. 어느 언어도 앞세우지 않는다(사용자 2026-12-23: 30개 언어는 모두 평등 —
  // 전에는 한국어·태국어·영어가 맨 앞이었다).
  const named = MY_LANGS.map((code) => ({
    code,
    own: OWN_NAME[code] || langNameIn(code, code), // 그 언어로 쓴 이름(한국어, English, ไทย …)
    here: langNameIn(code, MY), // 지금 내 언어로 쓴 이름
  }));
  try {
    named.sort((a, b) => a.here.localeCompare(b.here, MY));
  } catch {
    named.sort((a, b) => a.here.localeCompare(b.here));
  }
  for (const { code, own, here } of named) {
    const o = document.createElement('option');
    o.value = code;
    o.textContent = own === here || code === MY ? own : `${own} — ${here}`;
    sel.appendChild(o);
  }
  sel.value = MY;
  // 옵션 글은 이미 각 언어로 썼다 — 화면 글 옮기기에서 뺀다.
  sel.dataset.noi18n = '';
  showAppName().finally(localize);
});

// 확장 이름을 내 언어로(1.36.5) — 크롬이 확장 관리·스토어에 보이는 이름(_locales/<언어>/messages.json)과 같은 글.
// 한국어 제목을 구글로 옮기면 'Traductor múltiple' 처럼 스토어 이름('Multitraductor')과 달라진다. 그 언어 파일이 없으면 영어.
const LOCALE_OF = { 'zh-CN': 'zh_CN', 'zh-TW': 'zh_TW', pt: 'pt_BR', tl: 'fil' };
async function showAppName() {
  for (const loc of [LOCALE_OF[MY] || MY, 'en']) {
    try {
      const r = await fetch(chrome.runtime.getURL(`_locales/${loc}/messages.json`));
      if (!r.ok) continue;
      const name = (await r.json()).appName.message;
      if (!name) continue;
      $('header h1').textContent = name;
      document.title = name;
      return;
    } catch {
      // 그 언어 파일이 없다 — 다음(영어)
    }
  }
}

$('#lang').addEventListener('change', async (e) => {
  const v = e.target.value;
  await chrome.storage.local.set({ 'gm:myLang': v });
  chrome.runtime.sendMessage({ t: 'helper-lang' }).catch(() => {});
  // 창을 새로 그려 바로 그 언어로. 안내는 다시 연 뒤에 보인다.
  await chrome.storage.session.set({ langChanged: v }).catch(() => {});
  location.reload();
});
chrome.storage.session
  .get('langChanged')
  .then(({ langChanged }) => {
    if (!langChanged) return;
    chrome.storage.session.remove('langChanged');
    $('#langnote').textContent = '바꿨습니다 — 열려 있는 페이지도 바로 그 언어로 바뀝니다. 번역 도우미도 몇 초 안에 따라 바뀝니다.';
  })
  .catch(() => {});

// 이 창의 한국어 글을 내 언어로(스크립트의 uiLocalize 와 같은 방식·같은 저장소 gm:uiTr:<언어>).
const UI_RUN = /[ㄱ-ㆎ가-힣](?:[^\n"“”'‘’「」→←<>{}[\]|]*[ㄱ-ㆎ가-힣.…!?])?/g;
const HANGUL = /[ㄱ-ㆎ가-힣]/;
let uiTr = null;
const uiQueue = new Set();
const uiWaiting = new Set();
let uiTimer = 0;

async function uiTranslate(runs) {
  const base = 'https://translate.googleapis.com/translate_a/';
  try {
    const r = await fetch(
      `${base}t?client=dict-chrome-ex&sl=ko&tl=${encodeURIComponent(MY)}&` + runs.map((s) => 'q=' + encodeURIComponent(s)).join('&'),
      { credentials: 'omit' }
    );
    const j = await r.json();
    const arr = Array.isArray(j) ? j.map((x) => (Array.isArray(x) ? x[0] : x)) : [];
    if (arr.length === runs.length && arr.every((x) => typeof x === 'string')) return arr;
  } catch {
    /* 아래 한 줄씩 */
  }
  return Promise.all(
    runs.map(async (s) => {
      try {
        const r = await fetch(`${base}single?client=gtx&sl=ko&tl=${encodeURIComponent(MY)}&dt=t&q=${encodeURIComponent(s)}`, {
          credentials: 'omit',
        });
        const j = await r.json();
        return (j[0] || []).map((x) => x[0]).join('');
      } catch {
        return '';
      }
    })
  );
}

// 화면 글 표(1.37.0) — 스크립트 uiReplace 와 같은 ui-<내 언어>.txt(단어장 저장소). 페이지 쪽이 받아 둔 사본(gm:langGlossary:…)을
// 먼저 쓰고, 없거나 하루 넘었으면 GitHub 에서 받는다(3초). 짧은 낱말을 뜻이 분명한 영어에서 옮긴 값이라 구글보다 먼저.
let uiTable = null;
const squashUi = (s) => s.replace(/\s+/g, '').toLowerCase();
async function uiTableLoad() {
  const key = `gm:langGlossary:ui-${MY}.txt`;
  let store = (await chrome.storage.local.get(key))[key];
  if (!store || !store.text || Date.now() - (store.at || 0) > 864e5) {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 3000);
      const r = await fetch(`https://raw.githubusercontent.com/wotjq2/th-korean-glossary/main/ui-${MY}.txt`, { signal: ctl.signal, credentials: 'omit' });
      clearTimeout(t);
      if (r.ok) {
        store = { text: await r.text(), at: Date.now() };
        chrome.storage.local.set({ [key]: store });
      }
    } catch {
      /* 받지 못하면 구글만 */
    }
  }
  if (!store || !store.text) return;
  const m = new Map();
  let on = false;
  for (const line of store.text.split('\n')) {
    const l = line.trim();
    if (l.startsWith('#')) {
      if (/^#\s*===.*직접 고른 말/.test(l)) on = true;
      continue;
    }
    const i = l.indexOf('=');
    if (on && i > 0) m.set(squashUi(l.slice(0, i)), l.slice(i + 1).trim());
  }
  if (m.size) uiTable = m;
}

// 스크립트 uiLook 과 같다: 글자 그대로 → 숫자를 {n} 으로 바꾼 꼴. '=' 가 든 글은 표에 '＝' 로 적혀 있다(1.39.2).
const UI_NUM = /\d+(?:\.\d+)?/g;
function uiLook(run) {
  if (!uiTable) return null;
  const get = (s) => uiTable.get(squashUi(s).replace(/=/g, '＝'));
  const whole = get(run);
  if (whole) return whole;
  const nums = run.match(UI_NUM);
  const t = nums && get(run.replace(UI_NUM, '{n}'));
  return t && t.split('{n}').length === nums.length + 1 ? t.replace(/\{n\}/g, () => nums.shift()) : null;
}

function uiReplace(text) {
  let missing = false;
  const out = text.replace(UI_RUN, (run) => {
    const t = uiLook(run);
    if (t) return t;
    if (uiTr[run] != null) return uiTr[run];
    uiQueue.add(run);
    missing = true;
    return run;
  });
  return missing ? null : out;
}

function uiFix(node) {
  if (node.nodeType === 3) {
    const v = node.nodeValue;
    if (!v || !HANGUL.test(v) || (node.parentElement && node.parentElement.closest('[data-noi18n]'))) return;
    const out = uiReplace(v);
    if (out == null) uiWaiting.add(node);
    else if (out !== v) node.nodeValue = out;
    return;
  }
  for (const a of ['title', 'placeholder']) {
    const v = node.getAttribute(a);
    if (!v || !HANGUL.test(v)) continue;
    const out = uiReplace(v);
    if (out == null) uiWaiting.add(node);
    else if (out !== v) node.setAttribute(a, out);
  }
}

function uiWalk(root) {
  if (root.nodeType === 3) uiFix(root);
  else if (root.nodeType === 1 && !root.closest('[data-noi18n]')) {
    uiFix(root);
    for (const el of root.querySelectorAll('[title],[placeholder]')) uiFix(el);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) uiFix(n);
  }
  if (uiQueue.size && !uiTimer) uiTimer = setTimeout(uiFlush, 30);
}

async function uiFlush() {
  uiTimer = 0;
  const runs = [...uiQueue];
  uiQueue.clear();
  if (runs.length) {
    const got = await uiTranslate(runs);
    runs.forEach((r, i) => (uiTr[r] = got[i] && got[i].trim() ? got[i].trim() : r));
    chrome.storage.local.set({ ['gm:uiTr:' + MY]: uiTr });
  }
  const nodes = [...uiWaiting];
  uiWaiting.clear();
  for (const n of nodes) if (n.isConnected) uiFix(n);
  if (uiQueue.size && !uiTimer) uiTimer = setTimeout(uiFlush, 30);
}

async function localize() {
  if (MY === 'ko') return;
  uiTr = (await chrome.storage.local.get('gm:uiTr:' + MY))['gm:uiTr:' + MY] || {};
  await uiTableLoad();
  uiWalk(document.body);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') uiWalk(m.target);
      else if (m.type === 'attributes') uiWalk(m.target);
      else for (const n of m.addedNodes) uiWalk(n);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['title', 'placeholder'] });
}

(async () => {
  const box = $('#menu');
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let list = [];
  try {
    list = await chrome.tabs.sendMessage(tab.id, { t: 'gm-menu-list' });
  } catch {
    // 크롬 설정 화면처럼 확장이 못 들어가는 페이지, 또는 확장을 깐 뒤 아직 새로 고치지 않은 탭
  }
  if (!list || !list.length) {
    const p = document.createElement('div');
    p.className = 'empty';
    p.textContent = '이 탭에는 번역 메뉴가 없습니다. 방금 설치했다면 페이지를 새로 고쳐 주세요.';
    box.appendChild(p);
    return;
  }
  for (const c of list) {
    const b = document.createElement('button');
    b.textContent = c.name;
    b.addEventListener('click', async () => {
      await chrome.tabs.sendMessage(tab.id, { t: 'gm-menu-run', id: c.id });
      window.close();
    });
    box.appendChild(b);
  }
})();

// 검색 Enter 한 번/두 번 — 스크립트 설정 창의 '검색 전 바뀐 검색어 확인' 과 같은 값(gm:confirmSearch, 기본 켬).
// 스크립트가 Enter 때마다 다시 읽어 열린 페이지에도 바로 적용된다.
chrome.storage.local.get(GM_PREFIX + 'confirmSearch').then((v) => {
  const on = v[GM_PREFIX + 'confirmSearch'];
  $('#confirm').checked = on === undefined ? true : !!on;
});
$('#confirm').addEventListener('change', (e) => chrome.storage.local.set({ [GM_PREFIX + 'confirmSearch']: e.target.checked }));

// ---- 영상 더빙·듣기: 큰 자료 받기·지우기 (2026-12-11, background.js 의 localDo) ----
// 이 창을 닫아도 받기는 이어진다(보이지 않는 창이 받는다). 쓸 수 없는 컴퓨터(그래픽카드·메모리)에는 보이지 않는다.
const LOCAL_SAY = {
  voice: ['더 자연스러운 더빙 목소리', '남자·여자 목소리와 감정을 살려 말합니다. 그래픽카드가 있는 컴퓨터에서 됩니다.'],
  ear: ['자막이 없는 유튜브 영상도 옮기기', '영상 소리를 듣고 자막을 만듭니다. 더빙도 됩니다.'],
};
const LOCAL_FAIL = { net: '받지 못했습니다. 인터넷을 확인하고 다시 눌러 주세요.', disk: '디스크에 빈자리가 모자랍니다.', bad: '파일이 잘못 왔습니다. 다시 눌러 주세요.' };
let localTimer = 0;

function localShow(info) {
  clearTimeout(localTimer);
  if (!info || !info.voice) return;
  let any = false;
  for (const [p, [name, hint]] of Object.entries(LOCAL_SAY)) {
    const i = info[p];
    let el = document.querySelector(`#litems [data-p="${p}"]`);
    if (!i || (!i.can && !i.have)) {
      if (el) el.remove();
      continue;
    }
    any = true;
    if (!el) {
      el = document.createElement('div');
      el.className = 'item';
      el.dataset.p = p;
      $('#litems').appendChild(el);
    }
    const st = i.getting ? 'get' : i.ready ? (i.bad ? 'bad' : 'ok') : i.fail ? 'fail' : i.have ? 'part' : 'new';
    const pct = Math.floor((i.have / i.total) * 100);
    if (el.dataset.st === st + (i.fail || '') && st === 'get') {
      el.querySelector('progress').value = pct;
      el.querySelector('.pct').textContent = pct + '%';
      continue;
    }
    el.dataset.st = st + (i.fail || '');
    el.textContent = '';
    const add = (tag, text, cls, to = el) => {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text) e.textContent = text;
      to.appendChild(e);
      return e;
    };
    const row = () => add('div', '', 'row');
    const btn = (to, text, c, cls) => add('button', text, cls, to).addEventListener('click', () => localCall(c, p));
    add('b', name);
    add('div', st === 'fail' ? LOCAL_FAIL[i.fail] || LOCAL_FAIL.net : st === 'bad' ? '이 컴퓨터에서는 느려서 쉬고 있습니다. 예전 방식으로 나옵니다.' : hint, 'hint');
    if (st === 'get') {
      const bar = add('progress');
      bar.max = 100;
      bar.value = pct;
      const r = row();
      const say = add('span', '', 'on', r);
      add('span', '받는 중', '', say);
      say.append(' ');
      const n = add('span', pct + '%', 'pct', say);
      n.dataset.noi18n = '';
      btn(r, '멈추기', 'stop');
    } else {
      const r = row();
      if (st === 'ok') add('span', '준비 끝', 'on', r);
      else if (st === 'bad') btn(r, '다시 해 보기', 'again', 'main');
      else if (i.can) btn(r, i.have ? `이어받기 (${pct}%)` : `내려받기 (${(i.total / 1e9).toFixed(1)}\u200E GB)`, 'get', 'main');
      if (i.have) btn(r, '지우기', 'del');
    }
  }
  $('#local').hidden = !any;
  if (info.voice.getting || info.ear.getting) localTimer = setTimeout(() => localCall('info'), 1000);
}

async function localCall(c, p) {
  localShow(await chrome.runtime.sendMessage({ t: 'local', c, p }).catch(() => null));
}
localCall('info');

// 번역 도우미 — background.js 가 네이티브 메시징으로 도우미 exe 에 묻고 시킨다.
// 크롬에 아직 이어지지 않은 PC(새 판 도우미가 한 번도 켜지지 않았거나 도우미가 없다)에서는 [켜기]가
// 예전부터 있던 th-korean-helper:// 주소로 켠다. 옛 판도 이 주소는 알고, 켜지면 1분 뒤 새 판으로 바뀌며
// 크롬에 자기를 등록한다 — 그다음부터는 [끄기]·'크롬과 함께 켜기' 도 된다.
const HELPER_LINK = 'th-korean-helper://start';
const HELPER_INSTALL =
  'powershell -NoExit -c "irm https://raw.githubusercontent.com/wotjq2/th-korean/main/line-helper/install.ps1 | iex"';
// 위 명령을 담은 설치 파일(더블클릭). 현장 다운로더도 이 주소로 받는다 — 이름·위치를 바꾸지 말 것.
const HELPER_SETUP_URL = encodeURI('https://raw.githubusercontent.com/wotjq2/th-korean/main/번역도우미_설치.cmd');
let helperLinked = true;

let helperReply = null; // 마지막 도우미 답 — '문제 알리기' 환경 줄

function showHelper(r) {
  helperReply = r;
  reportBuild();
  const st = $('#hstate');
  helperLinked = !!(r && r.ok);
  $('#hsetup').hidden = helperLinked;
  if (!helperLinked) {
    const notFound = /not found/i.test((r && r.error) || '');
    st.className = 'bad';
    st.textContent = notFound ? '아직 연결 안 됨' : '연결 실패: ' + ((r && r.error) || '?');
    $('#hon').disabled = false;
    $('#hoff').disabled = true;
    return;
  }
  st.className = r.running ? 'on' : 'off';
  st.textContent = r.running ? '켜짐' : '꺼짐';
  $('#hon').disabled = r.running;
  $('#hoff').disabled = !r.running;
  bridgeShow();
}

// 번역 다리(1.36.0~): 구글 번역이 막히면 도우미(LINE·화면 번역·자막)가 이 크롬의 내장 번역기를 빌려 쓴다 — 이어졌는지 한 줄로.
// 도우미가 켜져 있으면 상태를 물을 때 background 가 다리를 연다(곧 이어진다 — 0.5초씩 몇 번 다시 본다).
async function bridgeShow(tries = 0) {
  const el = $('#hbridge');
  if (!helperReply || !helperReply.ok || !helperReply.running) {
    el.hidden = true;
    return;
  }
  let s = null;
  try {
    s = await chrome.runtime.sendMessage({ t: 'mt-state' });
  } catch {
    s = null;
  }
  const st = s && s.state;
  el.hidden = false;
  if (st === 'up') el.textContent = '구글 번역이 막혀도 도우미는 이 크롬의 내장 번역기로 이어 번역합니다 (이어짐)';
  else if (st === 'old') el.textContent = '도우미가 옛 판이라 크롬 내장 번역기와 아직 못 이었습니다 — 도우미가 스스로 새 판으로 바뀌면(6시간 안) 이어집니다';
  else if (tries < 8) {
    el.textContent = '크롬 내장 번역기와 잇는 중…';
    setTimeout(() => bridgeShow(tries + 1), 500);
  } else el.textContent = '크롬 내장 번역기와 잇지 못했습니다 — 도우미를 껐다 켜 보세요';
}

async function helper(cmd) {
  $('#hon').disabled = true;
  $('#hoff').disabled = true;
  if (cmd !== 'status') $('#hstate').textContent = cmd === 'start' ? '켜는 중…' : '끄는 중…';
  showHelper(await chrome.runtime.sendMessage({ t: 'helper', cmd, manual: true }));
}

// 지금 탭의 페이지에서 주소를 누르게 한다. 크롬 설정 화면처럼 확장이 못 들어가는 탭이면 새 탭으로 연다.
async function startByLink() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let sent = false;
  try {
    sent = await chrome.tabs.sendMessage(tab.id, { t: 'helper-link', url: HELPER_LINK });
  } catch {
    sent = false;
  }
  if (!sent) await chrome.tabs.create({ url: HELPER_LINK });
  $('#hstate').className = 'off';
  $('#hstate').textContent = '켜는 중…';
  $('#hnote').textContent =
    '크롬이 "번역 도우미 열기?"를 물으면 "항상 허용"에 체크하고 열기. 처음이면 1분쯤 뒤 새 판으로 바뀌며 여기와 이어집니다.';
}

$('#hon').addEventListener('click', () => (helperLinked ? helper('start') : startByLink()));
// GitHub 에서 설치 파일을 받아 다운로드 폴더를 열어 준다. 크롬 확장은 받은 프로그램을 직접 실행할 수 없다.
$('#hget').addEventListener('click', async () => {
  const hnote = $('#hnote');
  let id;
  try {
    id = await chrome.downloads.download({ url: HELPER_SETUP_URL });
  } catch (e) {
    hnote.textContent = '받기 실패: ' + ((e && e.message) || e);
    return;
  }
  hnote.textContent = '받는 중…';
  // 파일이 작아(수백 바이트) 지켜보기 전에 끝나 있을 수 있다 — 바뀜 알림과 지금 상태를 같이 본다.
  let settled = false;
  const settle = (state, danger) => {
    if (settled) return;
    if (danger && !/^(safe|accepted)$/.test(danger)) {
      hnote.textContent = '크롬이 "위험할 수 있는 파일"이라고 물으면 [유지]를 누르세요.';
    }
    if (state === 'complete') {
      settled = true;
      hnote.textContent = '받았습니다 — 열린 폴더의 번역도우미_설치.cmd 를 더블클릭하세요. 설치가 끝나면 도우미가 켜지고 여기와 이어집니다.';
      chrome.downloads.show(id);
    } else if (state === 'interrupted') {
      settled = true;
      hnote.textContent = '받기가 바로 취소됐습니다 — IDM 같은 다운로드 프로그램이 가로챘을 수 있습니다(잠시 끄고 다시).';
    }
    if (settled) chrome.downloads.onChanged.removeListener(watch);
  };
  const watch = (d) => {
    if (d.id === id) settle(d.state && d.state.current, d.danger && d.danger.current);
  };
  chrome.downloads.onChanged.addListener(watch);
  const [item] = await chrome.downloads.search({ id });
  if (item) settle(item.state, item.danger);
});

$('#hcopy').addEventListener('click', async () => {
  await navigator.clipboard.writeText(HELPER_INSTALL);
  $('#hnote').textContent = '설치 명령을 복사했습니다 — 윈도우 키+R → Ctrl+V → Enter. 설치가 끝나면 도우미가 켜지고 여기와 이어집니다.';
});
$('#hoff').addEventListener('click', () => helper('stop'));
chrome.storage.local.get('helperAuto').then(({ helperAuto = true }) => {
  $('#hauto').checked = helperAuto;
});
$('#hauto').addEventListener('change', (e) => chrome.storage.local.set({ helperAuto: e.target.checked }));
helper('status');

// Tampermonkey 저장소 탭은 { "이름": 값, ... } 꼴이다. 이 확장이 내보낸 것도 같은 꼴.
$('#import').addEventListener('click', async () => {
  let obj;
  try {
    obj = JSON.parse($('#data').value);
  } catch {
    note('읽을 수 없는 내용입니다. 저장소 탭의 내용을 처음부터 끝까지 그대로 붙여 넣어 주세요.');
    return;
  }
  if (obj && typeof obj === 'object' && obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)) obj = obj.data;
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    note('설정 묶음({ … })이 아닙니다.');
    return;
  }
  const items = {};
  for (const [k, v] of Object.entries(obj)) items[GM_PREFIX + k] = v;
  await chrome.storage.local.set(items);
  note(`설정 ${Object.keys(items).length}개를 가져왔습니다. 열려 있는 페이지는 새로 고쳐 주세요.`);
});

$('#export').addEventListener('click', async () => {
  const all = await chrome.storage.local.get(null);
  const out = {};
  for (const [k, v] of Object.entries(all)) {
    if (!k.startsWith(GM_PREFIX)) continue;
    const key = k.slice(GM_PREFIX.length);
    if (!SKIP_EXPORT.has(key)) out[key] = v;
  }
  $('#data').value = JSON.stringify(out, null, 1);
  $('#data').select();
  note(`설정 ${Object.keys(out).length}개 — API 키·토큰이 들어 있으니 GitHub 폴더 밖에 보관하세요.`);
});

// ---- 문제 알리기 (2026-11-22, 1.35.8) ----
// 번역 스크립트가 없는 탭(크롬 설정·새 탭)에서도, 도우미처럼 페이지와 상관없는 문제도 알리게. 페이지 번역 문제는 그 페이지의
// '한' 설정 창이 더 자세하다(그 탭에서 바꾼 말을 고른다 — 스크립트의 reportWire). 받는 곳은 원격 설정 report(스크립트와 같은 꼴).
const REPORT_DEFAULT = { url: 'https://github.com/wotjq2/th-korean/issues/new', titleParam: 'title', bodyParam: 'body', maxUrl: 7000 };
let reportTo = REPORT_DEFAULT;
let reportStore = {};
const reportSafe = (s) => String(s == null ? '' : s).replace(/@(?=[\w-])/g, '@​');

function reportDate(t) {
  const d = new Date(t);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function reportBrowser() {
  const ua = navigator.userAgent || '';
  let name = '?';
  for (const [re, n] of [[/Edg\/(\d+)/, 'Edge'], [/Whale\/(\d+)/, 'Whale'], [/OPR\/(\d+)/, 'Opera'], [/Chrome\/(\d+)/, 'Chrome']]) {
    const m = ua.match(re);
    if (m) {
      name = `${n} ${m[1]}`;
      break;
    }
  }
  const os = /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '?';
  return `${name} · ${os}`;
}

function reportPick(text) {
  try {
    const r = JSON.parse(text || '{}').report;
    const ok = (v, re) => typeof v === 'string' && re.test(v);
    if (!r || !ok(r.url, /^https:\/\/[^\s"'<>\\]{6,290}$/)) return REPORT_DEFAULT;
    return {
      url: r.url,
      titleParam: r.titleParam === '' ? '' : ok(r.titleParam, /^[\w.-]{1,40}$/) ? r.titleParam : REPORT_DEFAULT.titleParam,
      bodyParam: ok(r.bodyParam, /^[\w.-]{1,40}$/) ? r.bodyParam : REPORT_DEFAULT.bodyParam,
      maxUrl: typeof r.maxUrl === 'number' && r.maxUrl >= 1000 && r.maxUrl <= 16000 ? r.maxUrl : REPORT_DEFAULT.maxUrl,
    };
  } catch {
    return REPORT_DEFAULT;
  }
}

function reportHelperLine() {
  const r = helperReply;
  if (!r) return '확인 중';
  if (r.ok) return r.running ? '켜짐' : '꺼짐';
  return /not found/i.test(String(r.error || '')) ? '이 PC 에 없음(또는 아직 크롬과 이어지지 않음)' : `연결 실패: ${String(r.error || '?').slice(0, 80)}`;
}

function reportBuild() {
  const body = $('#rbody');
  if (!body) return;
  const rc = reportStore['gm:remoteConfig'];
  const problems = Array.isArray(reportStore['gm:problemLog']) ? reportStore['gm:problemLog'].filter((e) => e && typeof e.msg === 'string') : [];
  const out = [
    '### 무슨 일인가요?',
    reportSafe($('#rwhat').value.trim()) || '(안 적음)',
    '',
    '### 환경',
    `- 멀티 번역기 ${chrome.runtime.getManifest().version} (크롬 확장 창에서 보냄)`,
    `- 브라우저: ${reportBrowser()} · 브라우저 언어 ${navigator.language || '?'}`,
    `- 내 언어: ${MY}`,
    `- 원격 설정: ${rc && rc.at ? reportDate(rc.at) + ' 받음' : '기본값(아직 받지 못함)'}`,
    `- 번역 도우미: ${reportHelperLine()}`,
    '',
    `### 최근 문제 기록 (이 PC, ${problems.length}개)`,
  ];
  if (!problems.length) out.push('- 없음');
  for (const e of problems.slice(-20)) out.push(`- ${reportDate(e.at)} ${e.host || ''} · ${reportSafe(e.msg)}` + (e.n > 1 ? ` (×${e.n})` : ''));
  body.value = out.join('\n');
  reportView();
}

// 내 언어가 한국어가 아니면(1.35.9) 보낼 글(개발자가 읽는 한국어)을 읽기 칸에 보여 준다 — 이 창의 화면 글 옮기기(localize)가
// 그 칸을 내 언어로 바꿔 보여 무엇이 나가는지 읽을 수 있다. 보내는 글은 그대로. '그대로 보기·고치기' 로 원래 칸을 연다.
let reportRawOpen = false;
function reportView() {
  const foreign = MY !== 'ko';
  $('#rview').hidden = !foreign;
  $('#rraw').hidden = !foreign;
  $('#rbody').hidden = foreign && !reportRawOpen;
  if (foreign) $('#rview').textContent = $('#rbody').value;
}
$('#rraw').addEventListener('click', () => {
  reportRawOpen = !reportRawOpen;
  reportView();
});
$('#rbody').addEventListener('input', () => {
  if (MY !== 'ko') $('#rview').textContent = $('#rbody').value;
});
myLangReady.then(reportView);

function reportTitle() {
  const first = $('#rwhat').value.trim().split('\n')[0];
  const t = reportSafe(`[문제] ${first || '확장 창에서'}`);
  return t.length > 90 ? t.slice(0, 89) + '…' : t;
}

chrome.storage.local.get(['gm:remoteConfig', 'gm:problemLog']).then((v) => {
  reportStore = v;
  reportTo = reportPick(v['gm:remoteConfig'] && v['gm:remoteConfig'].text);
  reportBuild();
});
$('#rwhat').addEventListener('input', reportBuild);

$('#rsend').addEventListener('click', async () => {
  const R = reportTo;
  const body = $('#rbody').value.trim();
  const sep = R.url.includes('?') ? '&' : '?';
  const q = R.titleParam ? [`${R.titleParam}=${encodeURIComponent(reportTitle())}`] : [];
  let url = R.url + sep + [...q, `${R.bodyParam}=${encodeURIComponent(body)}`].join('&');
  if (url.length > R.maxUrl) {
    await navigator.clipboard.writeText(body).catch(() => {});
    url = R.url + sep + [...q, `${R.bodyParam}=${encodeURIComponent('(내용이 길어 따로 복사해 두었습니다 — 이 칸을 지우고 Ctrl+V 로 붙여 넣어 주세요)')}`].join('&');
  }
  await chrome.tabs.create({ url });
});

$('#rcopy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(`${reportTitle()}\n\n${$('#rbody').value.trim()}`);
    $('#rnote').textContent = '복사했습니다. 메일·메신저에 붙여 넣어 개발자에게 보내 주세요.';
  } catch {
    $('#rnote').textContent = '복사하지 못했습니다. 위 칸의 글을 모두 골라 Ctrl+C 하세요.';
    $('#rbody').select();
  }
});
