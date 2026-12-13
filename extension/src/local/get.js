// ---------------------------------------------------------------------------
// 멀티 번역기 — 보이지 않는 창(offscreen)의 앞머리: 큰 자료 받기(get-worker.js)를 맡고, background.js 의 물음(t:'local-do')에
// 답한다. 듣기(ear.js)·목소리(voice.js)도 이 창에서 돈다 — 크롬은 확장마다 이런 창을 하나만 허락한다.
// ---------------------------------------------------------------------------

/* global chrome, LZK_PACKS, packInfo */
/* exported LZK_LOCAL */
'use strict';

// busy: 이름 → 지금 일하는 중인지 묻는 함수. 아무도 일하지 않으면 창을 닫아 메모리를 비운다.
const LZK_LOCAL = { busy: new Map(), slowVoice: null };

(() => {
  const gets = {}; // 이름 → { worker, have, fail, why }

  const stop = (id) => {
    const g = gets[id];
    if (g && g.worker) g.worker.terminate();
    delete gets[id];
  };

  function start(id, base) {
    if (gets[id] && gets[id].worker) return;
    const g = { worker: new Worker('get-worker.js'), have: 0, fail: '', why: '' };
    gets[id] = g;
    const end = (fail, why) => {
      if (gets[id] !== g) return;
      g.worker.terminate();
      g.worker = null;
      if (fail) Object.assign(g, { fail, why });
      else delete gets[id];
    };
    g.worker.onmessage = ({ data }) => {
      if (data.have != null) g.have = data.have;
      else if (data.done) end();
      else if (data.fail) end(data.fail, data.why);
    };
    g.worker.onerror = (e) => end('net', String(e.message || 'worker'));
    g.worker.postMessage({ id, base: /^https:\/\/[^\s]+\/$/.test(base || '') ? base : '' });
  }

  async function info(id) {
    const g = gets[id];
    if (g && g.worker) {
      const total = LZK_PACKS[id].files.reduce((s, f) => s + f[1], 0);
      return { total, have: g.have, ready: false, getting: true };
    }
    return { ...(await packInfo(id)), ...(g ? { fail: g.fail, why: g.why } : {}) };
  }

  LZK_LOCAL.busy.set('get', () => Object.values(gets).some((g) => g.worker));

  chrome.runtime.onMessage.addListener((m, sender, reply) => {
    if (!m || m.t !== 'local-do' || sender.id !== chrome.runtime.id || !LZK_PACKS[m.p]) return undefined;
    if (m.c === 'get') start(m.p, m.base);
    else if (m.c === 'stop') stop(m.p);
    info(m.p).then(reply, () => reply(null));
    return true;
  });

  // 할 일이 없으면 닫는다
  setInterval(() => {
    if (![...LZK_LOCAL.busy.values()].some((f) => f())) window.close();
  }, 15000);
})();
