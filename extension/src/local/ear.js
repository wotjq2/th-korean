// ---------------------------------------------------------------------------
// 멀티 번역기 — 듣기: 자막이 없는 영상의 소리를 글로 받아 적는다(2026-12-11). 무료 공개 모델 Qwen3-ASR 0.6B(Apache-2.0)를
// wllama(llama.cpp 의 크롬판, MIT)로 이 컴퓨터 안에서 돌린다. 소리는 인터넷으로 나가지 않는다.
// 번역 스크립트(content.js)가 포트 'lzk-ear' 로 이어 온다:
//   받는 것: hear {id, wav(base64), title}
//   보내는 것: state {state:'sleep'|'load'|'ready'|'slow'|'dead', why} · heard {id, text, lang, ms}
// 그래픽카드(WebGPU)로 먼저 해 보고, 안 되거나 느리면 CPU 로, 그래도 말보다 느리면 'slow'(못 씀)라고 알린다.
// ---------------------------------------------------------------------------

/* global chrome, LZK_PACKS, LZK_LOCAL, packFile */
'use strict';

(() => {
  const IDLE_MS = 3 * 60000; // 이만큼 듣지 않으면 모델을 내린다(메모리 1~1.6 GB)
  const SLOW = 0.85; // 소리 1초를 받아 적는 데 이보다(초) 오래 걸리면 못 쓴다
  const ASK_MS = 45000;
  let state = 'sleep';
  let why = '';
  let eng = null;
  let modes = null; // 아직 해 보지 않은 방법들
  let mode = '';
  let busy = false;
  let errs = 0; // 잇달아 실패한 수
  let lastUse = Date.now();
  let pace = []; // [걸린 ms, 소리 ms] — 그 방법으로 처음 한 것은 빼고(그래픽카드 프로그램을 엮느라 느리다)
  let queue = []; // { port, id, wav, title }
  const ports = new Set();

  const tell = (port, m) => {
    try {
      port.postMessage(m);
    } catch {
      /* 닫힌 탭 */
    }
  };
  const setState = (s, w = '') => {
    state = s;
    why = w;
    for (const p of ports) tell(p, { r: 'state', state, why });
    // 이 컴퓨터에서는 못 쓴다 — 한동안 다시 해 보지 않게 적어 둔다(background.js)
    if (s === 'slow' || s === 'dead') chrome.runtime.sendMessage({ t: 'local', c: 'bad', p: 'ear', why: s, note: w }).catch(() => {});
  };

  async function unload() {
    const e = eng;
    eng = null;
    if (e) await e.exit().catch(() => {});
  }

  async function load() {
    if (!modes) {
      let gpu = null;
      try {
        gpu = navigator.gpu && (await navigator.gpu.requestAdapter());
      } catch {
        gpu = null;
      }
      modes = gpu && !(gpu.info && gpu.info.isFallbackAdapter) ? ['gpu', 'cpu'] : ['cpu'];
      mode = modes.shift();
    }
    setState('load');
    const files = await Promise.all(LZK_PACKS.ear.files.map(([rel]) => packFile('ear', rel)));
    if (files.some((f) => !f)) throw new Error('자료가 없음');
    const { Wllama } = await import('./wl/index.js');
    for (;;) {
      const quiet = { debug() {}, log() {}, warn() {}, error() {} };
      const e = new Wllama({ default: new URL('wl/wllama.wasm', location.href).href }, { logger: quiet, suppressNativeLog: true });
      e.setCompat(null); // 옛 크롬용 엔진은 밖에서 받아야 한다 — 쓰지 않는다
      try {
        await e.loadModel(files, {
          n_ctx: 1024, n_batch: 256, n_ubatch: 256, n_parallel: 1, jinja: true,
          ...(mode === 'cpu' ? { n_gpu_layers: 0, n_threads: Math.max(2, Math.min(6, Math.floor((navigator.hardwareConcurrency || 4) / 2))) } : {}),
        });
        eng = e;
        pace = [];
        return setState('ready');
      } catch (err) {
        await e.exit().catch(() => {});
        if (!modes.length) throw err;
        mode = modes.shift();
      }
    }
  }

  // 다음 방법으로. 남은 방법이 없으면 false
  async function next() {
    await unload();
    if (!modes.length) return false;
    mode = modes.shift();
    return true;
  }

  const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer;

  async function hear(j) {
    const data = bytes(j.wav);
    const audio = (data.byteLength - 44) / 32; // 16000Hz 16비트 한 줄 → ms
    const t0 = performance.now();
    const ctl = new AbortController();
    let late = 0;
    const r = await Promise.race([
      eng.createChatCompletion({
        messages: [...(j.title ? [{ role: 'system', content: j.title }] : []), { role: 'user', content: [{ type: 'audio', data }] }],
        temperature: 0, max_tokens: 300, abortSignal: ctl.signal,
      }),
      new Promise((res, rej) => {
        late = setTimeout(() => {
          rej(new Error('너무 오래 걸림'));
          ctl.abort();
        }, ASK_MS);
      }),
    ]).finally(() => clearTimeout(late));
    const ms = performance.now() - t0;
    const m = r.choices[0].message;
    pace.push([ms, audio]);
    if (pace.length > 9) pace.splice(1, 1);
    return { text: String(m.content || ''), lang: (/language\s+([A-Za-z]+)/.exec(m.reasoning_content || '') || [])[1] || '', ms: Math.round(ms) };
  }

  // 말보다 느린가 — 처음 것을 빼고 셋, 소리 8초 넘게 들은 뒤에
  function slow() {
    const l = pace.slice(1);
    const sum = l.reduce((s, p) => [s[0] + p[0], s[1] + p[1]], [0, 0]);
    return l.length >= 3 && sum[1] > 8000 && sum[0] > sum[1] * SLOW;
  }

  async function pump() {
    if (busy) return;
    busy = true;
    try {
      while (queue.length && state !== 'slow' && state !== 'dead') {
        lastUse = Date.now();
        if (!eng) await load();
        const j = queue.shift();
        if (!j) break;
        if (!ports.has(j.port)) continue;
        try {
          const r = await hear(j);
          errs = 0;
          tell(j.port, { r: 'heard', id: j.id, ...r });
        } catch (e) {
          // 그래픽카드가 죽었거나 너무 오래 걸렸다 — 모델을 다시 올려 이 소리를 한 번 더, 또 안 되면 다음 방법으로
          queue.unshift(j);
          if (++errs % 2) await unload();
          else if (!(await next())) throw e;
          continue;
        }
        if (slow() && !(await next())) setState('slow');
      }
    } catch (e) {
      setState('dead', String((e && e.message) || e).slice(0, 200));
      await unload();
    } finally {
      busy = false;
      lastUse = Date.now();
    }
    if (state === 'slow' || state === 'dead') {
      for (const j of queue) tell(j.port, { r: 'heard', id: j.id, text: '', lang: '', fail: true });
      queue = [];
    }
  }

  // 들을 소리가 오기 전에 모델만 미리 올린다(영상을 막 튼 때)
  async function warm() {
    if (busy || eng || state === 'slow' || state === 'dead') return;
    busy = true;
    try {
      await load();
    } catch (e) {
      setState('dead', String((e && e.message) || e).slice(0, 200));
      await unload();
    } finally {
      busy = false;
      lastUse = Date.now();
    }
    pump();
  }

  // 더빙 목소리가 그래픽카드가 바빠 밀릴 때: 듣기를 CPU 로 비켜 준다 → 비켰으면 true
  LZK_LOCAL.slowVoice = () => {
    if (!eng || mode !== 'gpu' || !modes.length) return false;
    const go = async () => {
      if (busy) return setTimeout(go, 500);
      busy = true;
      if (mode === 'gpu') await next();
      busy = false;
      return pump();
    };
    go();
    return true;
  };

  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== 'lzk-ear' || !port.sender || port.sender.id !== chrome.runtime.id) return;
    ports.add(port);
    lastUse = Date.now();
    tell(port, { r: 'state', state, why });
    port.onMessage.addListener((m) => {
      if (m && m.c === 'warm') return warm();
      if (!m || m.c !== 'hear' || typeof m.wav !== 'string') return;
      lastUse = Date.now();
      if (state === 'slow' || state === 'dead') return tell(port, { r: 'heard', id: m.id, text: '', lang: '', fail: true });
      queue.push({ port, id: m.id, wav: m.wav, title: String(m.title || '').slice(0, 200) });
      pump();
    });
    port.onDisconnect.addListener(() => {
      void chrome.runtime.lastError;
      ports.delete(port);
      queue = queue.filter((j) => j.port !== port);
    });
  });

  LZK_LOCAL.busy.set('ear', () => busy || (ports.size > 0 && Date.now() - lastUse < IDLE_MS * 2) || Date.now() - lastUse < 60000);
  setInterval(() => {
    if (eng && !busy && Date.now() - lastUse > IDLE_MS) unload().then(() => state === 'ready' && setState('sleep'));
  }, 15000);
})();
