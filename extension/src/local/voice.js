// ---------------------------------------------------------------------------
// 멀티 번역기 — 더빙 목소리를 만드는 보이지 않는 창(offscreen, 2026-12-11).
// 무료 공개 목소리 모델 ZONOS3-Mini(Zyphra — 가중치 Apache-2.0, 코드 MIT)를 이 PC 의 그래픽카드(WebGPU)에서 돌린다. 인터넷으로
// 아무것도 보내지 않는다. 번역 스크립트(content.js)가 포트 'lzk-voice' 로 이어 온다:
//   받는 것: make {id, text, lang, who:'m'|'f', mood, at} 만들어 두기 · play {id, rate, vol} 들려주기 · stop · hold · go · vol {v}
//            · clear(밀린 만들기 지우기)
//   보내는 것: state {state:'load'|'ready'|'slow'|'dead', pct, why} · made {id, sec} · fail {id, why} · end {id} · gone {id}
// ---------------------------------------------------------------------------

/* global chrome, LZK_LOCAL */
'use strict';

(() => {
  const SR = 44100;
  const KEEP = 90; // 탭마다 들고 있는 말 수(넘치면 오래된 것부터 버린다 — 'gone' 으로 다시 만들게)
  const IDLE_MS = 5 * 60000; // 이만큼 쓰지 않으면 창을 닫아 그래픽카드 메모리를 비운다
  // 모델에 함께 든 목소리(말하는 이를 흉내 내지 않는다). 그 언어의 목소리가 없으면 영어 목소리로 그 언어를 말한다.
  const VOICES = {
    ko: { m: 'default_aa6e36b246dc01f9', f: 'default_b7a257a5b1478493' },
    zh: { m: 'default_d8a9b688b64e638d', f: 'default_eaee7325255d4783' },
    en: { m: 'default_34370fd91e3484ef', f: 'default_de4d191ca7574982' },
    fr: { m: 'default_517319c805b927e9', f: 'default_792987ff6236e50d' },
    de: { m: 'default_ec650ef042ed1f14', f: 'default_09d206a5b067ae71' },
    it: { m: 'default_ccb71e6596453e72', f: 'default_792987ff6236e50d' },
    es: { m: 'default_87250baa043e5bba', f: 'default_43e790fc116fd62a' },
    pt: { m: 'default_4562e98e005b69cc', f: 'default_e11f53895cad62fa' },
    hi: { m: 'default_849a62ace1f85759', f: 'default_f76cf78a50cf8496' },
    te: { m: 'default_26fb443b7759bce0', f: 'default_c3bb44b62cf13a5c' },
  };
  // 모델이 쓰는 언어 이름이 다른 것, 그리고 '빠뜨림·헛소리 막기'(laci)가 되는 언어
  const CODE = { en: 'en_us', fr: 'fr_fr', pt: 'pt_br', zh: 'cmn' };
  const LACI = new Set('ar bn cmn de en_us es fr_fr hi id it ja ko mr pt_br ru te ur vi'.split(' '));
  const NEAR = { ja: 'ko', mr: 'hi', bn: 'hi', ur: 'hi', gu: 'hi', pa: 'hi', or: 'hi', ta: 'te', kn: 'te', ml: 'te', th: 'zh', vi: 'zh' };
  const voiceOf = (lang, who) => (VOICES[lang] || VOICES[NEAR[lang]] || VOICES.en)[who === 'm' ? 'm' : 'f'];
  // 감정은 알아듣기 쉬운 만큼만(모델이 적어 둔 안전한 값 안쪽)
  const MOOD_MAX = { 'emotions.angry': 2.5, 'emotions.sad': 4, 'emotions.happy': 3, 'emotions.scared': 6, 'emotions.surprised': 3, 'delivery.whisper': 0.8 };

  let eng = null;
  let state = 'load';
  let pct = 0;
  let why = '';
  let busy = false;
  let lastUse = Date.now();
  const pace = []; // 최근에 만든 말들: [걸린 초, 말 길이 초]
  const tabs = new Set(); // { port, queue, takes: Map(id → { audio, url, sec }), now }

  const tell = (tab, m) => {
    try {
      tab.port.postMessage(m);
    } catch {
      /* 닫힌 탭 */
    }
  };
  const news = () => ({ r: 'state', state, pct, why });
  const setState = (s, w = '') => {
    state = s;
    why = w;
    for (const t of tabs) tell(t, news());
  };

  let booted = false;
  async function boot() {
    if (booted) return;
    booted = true;
    try {
      const e = await import('./engine/engine.js');
      e.engine.onFatal((m) => setState('dead', m));
      await e.engine.init((p) => {
        const n = p && p.total ? Math.min(99, Math.floor((100 * p.loaded) / p.total)) : 0;
        if (n === pct) return;
        pct = n;
        for (const t of tabs) tell(t, news());
      }, { base: new URL('models/', location.href).href, cache: false });
      eng = e;
      // 처음 한 번은 그래픽카드 프로그램을 엮느라 느리다 — 지금 한 번 만들어 버린다
      await make({ text: '안녕하세요. 반갑습니다.', lang: 'ko', who: 'f' }, 1);
      setState('ready');
      pump();
    } catch (err) {
      setState('dead', String((err && err.message) || err));
    }
  }

  // 말 한 마디 만들기 → Float32Array(앞뒤 조용한 곳은 자른다)
  async function make(j, seed) {
    const controls = {};
    for (const [k, v] of Object.entries(j.mood || {})) if (MOOD_MAX[k] && v > 0) controls[k] = Math.min(MOOD_MAX[k], v);
    const language = CODE[j.lang] || j.lang;
    const r = await eng.localFetch('/v2/generate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        text: j.text, language, speaker_embedding_id: voiceOf(j.lang, j.who), stream: false, format: 'pcm', seed, laci: LACI.has(language),
        ...(Object.keys(controls).length ? { controls } : {}),
      }),
    });
    if (r.status !== 200) throw new Error((await r.text()).slice(0, 200));
    const x = new Float32Array(await r.arrayBuffer());
    let a = 0;
    while (a < x.length && Math.abs(x[a]) < 0.006) a++;
    let b = x.length - 1;
    while (b > a && Math.abs(x[b]) < 0.003) b--;
    return x.slice(Math.max(0, a - SR * 0.02), Math.min(x.length, b + SR * 0.06));
  }

  // 소리 크기를 고르게(말마다 크고 작지 않게) 하고 16비트 WAV 로
  function wav(x) {
    let e = 0;
    let top = 0;
    for (const s of x) {
      e += s * s;
      top = Math.max(top, Math.abs(s));
    }
    const rms = Math.sqrt(e / Math.max(1, x.length));
    const g = rms > 0.0005 ? Math.min(0.095 / rms, 0.97 / Math.max(top, 0.01), 6) : 1;
    const b = new DataView(new ArrayBuffer(44 + x.length * 2));
    const w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF');
    b.setUint32(4, 36 + x.length * 2, true);
    w(8, 'WAVEfmt ');
    b.setUint32(16, 16, true);
    b.setUint16(20, 1, true);
    b.setUint16(22, 1, true);
    b.setUint32(24, SR, true);
    b.setUint32(28, SR * 2, true);
    b.setUint16(32, 2, true);
    b.setUint16(34, 16, true);
    w(36, 'data');
    b.setUint32(40, x.length * 2, true);
    const fade = Math.min(400, x.length >> 2);
    for (let i = 0; i < x.length; i++) {
      const k = Math.min(1, i / fade, (x.length - 1 - i) / fade);
      b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i] * g * k)) * 32767, true);
    }
    return new Blob([b.buffer], { type: 'audio/wav' });
  }

  // 말 길이가 글자 수에 비해 터무니없으면(헛소리·빠뜨림) 다시 만든다
  function odd(j, sec) {
    const n = (j.text.match(/[\p{L}\p{N}]/gu) || []).length;
    const per = /^(ko|zh|ja)$/.test(j.lang) ? 1 : 0.45;
    return sec > 1.6 + n * per * 0.42 || sec < n * per * 0.07;
  }

  async function pump() {
    if (busy || state !== 'ready') return;
    busy = true;
    try {
      for (;;) {
        let tab = null;
        for (const t of tabs) if (t.queue.length && (!tab || t.queue[0].at < tab.queue[0].at)) tab = t;
        if (!tab) break;
        const j = tab.queue.shift();
        lastUse = Date.now();
        try {
          const t0 = performance.now();
          let x = await make(j, 11);
          if (odd(j, x.length / SR)) {
            const y = await make(j, 12);
            if (!odd(j, y.length / SR) || Math.abs(y.length - x.length) < x.length) x = y;
          }
          const sec = x.length / SR;
          pace.push([(performance.now() - t0) / 1000, sec]);
          if (pace.length > 10) pace.shift();
          if (!tabs.has(tab)) continue;
          if (sec < 0.08) throw new Error('empty');
          const url = URL.createObjectURL(wav(x));
          const audio = new Audio(url);
          audio.preload = 'auto';
          keep(tab, j.id, { audio, url, sec });
          tell(tab, { r: 'made', id: j.id, sec });
        } catch (e) {
          tell(tab, { r: 'fail', id: j.id, why: String((e && e.message) || e).slice(0, 200) });
        }
        // 말을 만드는 데 말 길이보다 오래 걸리는 PC — 이 목소리로는 못 따라간다(예전 목소리로 돌아가게 알린다)
        if (pace.length >= 8) {
          const sum = pace.reduce((s, p) => [s[0] + p[0], s[1] + p[1]], [0, 0]);
          if (sum[0] > sum[1] * 1.3) {
            if (LZK_LOCAL.slowVoice && LZK_LOCAL.slowVoice()) pace.length = 0; // 같은 그래픽카드를 쓰던 듣기가 비켜 주었다
            else return setState('slow');
          }
        }
      }
    } finally {
      busy = false;
    }
  }

  function keep(tab, id, take) {
    tab.takes.set(id, take);
    for (const [k, t] of tab.takes) {
      if (tab.takes.size <= KEEP) break;
      if (tab.now === k) continue;
      URL.revokeObjectURL(t.url);
      tab.takes.delete(k);
    }
  }

  function hush(tab) {
    const t = tab.now != null && tab.takes.get(tab.now);
    tab.now = null;
    tab.held = false;
    if (t) t.audio.pause();
  }

  function play(tab, m) {
    const t = tab.takes.get(m.id);
    if (!t) return tell(tab, { r: 'gone', id: m.id });
    hush(tab);
    tab.now = m.id;
    const a = t.audio;
    const done = () => {
      if (tab.now !== m.id) return;
      tab.now = null;
      tell(tab, { r: 'end', id: m.id });
    };
    a.onended = done;
    a.onerror = done;
    a.preservesPitch = true;
    a.playbackRate = Math.max(0.7, Math.min(3, +m.rate || 1));
    a.volume = Math.max(0, Math.min(1, m.vol == null ? 1 : +m.vol));
    a.currentTime = 0;
    a.play().catch(done);
  }

  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== 'lzk-voice' || !port.sender || port.sender.id !== chrome.runtime.id) return;
    const tab = { port, queue: [], takes: new Map(), now: null, held: false };
    tabs.add(tab);
    lastUse = Date.now();
    boot();
    tell(tab, news());
    port.onMessage.addListener((m) => {
      if (!m || typeof m !== 'object') return;
      lastUse = Date.now();
      if (m.c === 'make') {
        if (typeof m.text !== 'string' || !m.text.trim()) return tell(tab, { r: 'fail', id: m.id, why: 'empty' });
        tab.queue.push({ id: m.id, text: m.text.slice(0, 240), lang: String(m.lang || 'ko'), who: m.who, mood: m.mood, at: +m.at || 0 });
        tab.queue.sort((a, b) => a.at - b.at);
        pump();
      } else if (m.c === 'play') play(tab, m);
      else if (m.c === 'stop') hush(tab);
      else if (m.c === 'clear') tab.queue = [];
      else if (m.c === 'vol') {
        const t = tab.now != null && tab.takes.get(tab.now);
        if (t) t.audio.volume = Math.max(0, Math.min(1, +m.v || 0));
      } else if (m.c === 'hold') {
        const t = tab.now != null && tab.takes.get(tab.now);
        if (t) t.audio.pause();
        tab.held = true;
      } else if (m.c === 'go') {
        const t = tab.now != null && tab.takes.get(tab.now);
        if (t && tab.held) t.audio.play().catch(() => {});
        tab.held = false;
      }
    });
    port.onDisconnect.addListener(() => {
      hush(tab);
      tabs.delete(tab);
      for (const t of tab.takes.values()) URL.revokeObjectURL(t.url);
    });
  });

  LZK_LOCAL.busy.set('voice', () => (booted && state === 'load') || (tabs.size > 0 && Date.now() - lastUse < IDLE_MS) || (booted && Date.now() - lastUse < 60000));
})();
