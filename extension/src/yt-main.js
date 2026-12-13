// ---------------------------------------------------------------------------
// 멀티 번역기 — 유튜브 페이지 쪽(world: MAIN)에서 도는 작은 부분.
// 쇼츠 플레이어는 유튜브 자막(CC)이 켜져 있을 때만 자막 파일을 받는다. 사용자(2026-11-02): 외국어가 나오면
// CC 가 켜지고 한국어 자막도 저절로 켜져야 한다. 플레이어의 자막 켜기(toggleSubtitlesOn 등)와 이 영상의
// 자막 목록(getPlayerResponse)은 페이지 쪽 자바스크립트에만 있어서, 번역 스크립트(확장의 격리된 쪽)가 문서
// 이벤트 'lzk-yt-cc' 로 부탁하면 여기서 부르고 'lzk-yt-cc-done' 으로 답한다(둘 다 JSON 글자).
//   부탁: { cmd: 'peek'(보기만) / 'on' / 'off', player, any: 쇼츠 플레이어 선택자 — 스크립트의 원격 설정에서 }
//   답:   { was: 부르기 전 CC 'on' / 'off' / 'none', id: 영상 id, tracks: ['th:asr', 'en', …] 또는 null(모름),
//           variants: ['gemini', '', …](tracks 와 같은 차례), orig: 원래 말소리의 언어('zh', 모르면 ''), meta: { title, author, keywords, live } }
// 선택자를 스크립트가 넘기므로 유튜브가 바뀌어도 config.json 만 고치면 이 파일은 그대로다.
// ---------------------------------------------------------------------------

const YT_SHORTS = 'ytd-reel-video-renderer[is-active] #shorts-player';
const YT_SHORTS_ANY = '#shorts-player';

function ytFind(sel, fallback) {
  try {
    return document.querySelector(sel || fallback);
  } catch {
    return document.querySelector(fallback);
  }
}

document.addEventListener('lzk-yt-cc', (e) => {
  let req = { cmd: String(e.detail || '') };
  try {
    if (req.cmd.startsWith('{')) req = JSON.parse(req.cmd);
  } catch {
    req = { cmd: '' };
  }
  const cmd = req.cmd;
  const out = { was: 'none', id: '', tracks: null };
  try {
    const p = ytFind(req.player, YT_SHORTS) || ytFind(req.any, YT_SHORTS_ANY);
    if (p && typeof p.toggleSubtitlesOn === 'function') {
      try {
        const r = p.getPlayerResponse();
        const v = (r && r.videoDetails) || {};
        out.id = v.videoId || '';
        // 자막 목록이 없는 영상(라이브 등)의 말 언어를 가늠할 단서 — 제목·채널 이름·태그(태그와 채널 이름은 유튜브가
        // 번역해 보이지 않는다).
        out.meta = { title: v.title || '', author: v.author || '', keywords: (v.keywords || []).slice(0, 30), live: !!v.isLiveContent };
        const list = r && r.captions && r.captions.playerCaptionsTracklistRenderer;
        const caps = (list && list.captionTracks) || [];
        out.tracks = caps.map((t) => t.languageCode + (t.kind ? `:${t.kind}` : ''));
        // 자막마다 주소의 variant(tracks 와 같은 차례, 없으면 '') — 유튜브가 2026-11 부터 말 언어와 상관없는 자동 자막
        // ('timing-optimized')을 하나 더 붙여서, 스크립트가 그것을 빼고 말 언어를 가늠한다.
        out.variants = caps.map((t) => {
          const m = /[?&]variant=([\w-]{1,40})/.exec(t.baseUrl || '');
          return m ? m[1] : '';
        });
        // 자동 더빙이 여럿 붙은 영상 — 말소리 목록에서 원래 것은 번호가 4 다('ko.3'=더빙, 'zh.4'=원래. 2026-12-11 YEyz8tYyKtc)
        const orig = ((list && list.audioTracks) || []).map((a) => /^([\w-]+)\.4$/.exec(a.audioTrackId || '')).find(Boolean);
        out.orig = orig ? orig[1] : '';
      } catch {
        out.tracks = null;
      }
      const t = typeof p.getOption === 'function' ? p.getOption('captions', 'track') : null;
      out.was = t && t.languageCode ? 'on' : 'off';
      if (cmd === 'on' && out.was === 'off') p.toggleSubtitlesOn();
      if (cmd === 'off' && out.was === 'on') p.toggleSubtitles();
    }
  } catch (err) {
    out.was = `error ${err && err.message}`;
  }
  document.dispatchEvent(new CustomEvent('lzk-yt-cc-done', { detail: JSON.stringify(out) }));
});

// ---------------------------------------------------------------------------
// 듣기 — 자막이 아예 없는 영상(사용자 2026-12-11, RjIEvNy34pI)을 이 PC 의 받아쓰기 프로그램이 듣고 옮기려면 말소리가 필요하다.
// 유튜브는 앞으로 나올 소리를 30초쯤 미리 받아 둔다. 그 소리 조각(이미 이 PC 에 온 것)을 번역 스크립트에 한 벌 건네면 화면보다
// 먼저 듣고, 말할 때 맞춰 더빙할 수 있다. 조각은 이 탭의 메모리에만 두고(8MB 까지) 어디에도 저장하거나 보내지 않는다.
// 받아쓰기 프로그램이 켜져 있을 때만 일한다 — 'hook' 부탁을 받기 전에는 페이지의 아무것도 건드리지 않는다.
//   부탁 'lzk-yt-ear': { cmd: 'hook'(지금부터 모아 둠) / 'on'(이 영상의 소리를 건넴) / 'off' / 'forget', player, any }
//   답 'lzk-yt-ear-done': { sid: 소리 줄 번호(0 = 아직 없음) } · 조각 'lzk-yt-ear-part': { sid, init, off(ms), bytes }
// ---------------------------------------------------------------------------
const YT_EAR_KEEP = 8 * 1024 * 1024;
const ytEar = { list: new Map(), n: 0, cur: 0, hooked: false };

function ytEarSend(s, part) {
  document.dispatchEvent(new CustomEvent('lzk-yt-ear-part', { detail: { sid: s.id, init: part.init, off: part.off, bytes: part.bytes } }));
}

function ytEarHook() {
  if (ytEar.hooked || typeof MediaSource !== 'function' || typeof SourceBuffer !== 'function') return;
  ytEar.hooked = true;
  const add = MediaSource.prototype.addSourceBuffer;
  const app = SourceBuffer.prototype.appendBuffer;
  MediaSource.prototype.addSourceBuffer = function addSourceBuffer(type) {
    const sb = add.apply(this, arguments);
    try {
      for (const [k, s] of ytEar.list) if (s.ms.readyState === 'closed') ytEar.list.delete(k);
      if (/^audio\//.test(type)) ytEar.list.set(sb, { id: ++ytEar.n, ms: this, init: null, parts: [], size: 0 });
    } catch {
      /* 소리를 못 모을 뿐 */
    }
    return sb;
  };
  SourceBuffer.prototype.appendBuffer = function appendBuffer(data) {
    const r = app.apply(this, arguments);
    try {
      const s = ytEar.list.get(this);
      if (s) {
        const bytes = (ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(data)).slice();
        // 첫머리(소리 꼴을 적은 곳): webm 1A 45 DF A3, mp4 ….ftyp
        const init = (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf) || String.fromCharCode(...bytes.subarray(4, 8)) === 'ftyp';
        const part = { init, off: Math.round((this.timestampOffset || 0) * 1000), bytes };
        if (init) s.init = part;
        s.parts.push(part);
        s.size += bytes.length;
        while (s.size > YT_EAR_KEEP && s.parts.length > 1) s.size -= s.parts.shift().bytes.length;
        if (ytEar.cur === s.id) setTimeout(() => ytEar.cur === s.id && ytEarSend(s, part), 0);
      }
    } catch {
      /* 소리를 못 모을 뿐 */
    }
    return r;
  };
}

try {
  if (localStorage.getItem('lzk-ear') === '1') ytEarHook(); // 지난번에 켜져 있었다 — 첫 소리 조각부터 모은다
} catch {
  /* 저장소를 못 쓰는 페이지 */
}

document.addEventListener('lzk-yt-ear', (e) => {
  let req = {};
  try {
    req = JSON.parse(String(e.detail || '{}'));
  } catch {
    req = {};
  }
  const out = { sid: 0 };
  try {
    if (req.cmd === 'hook' || req.cmd === 'on') {
      ytEarHook();
      localStorage.setItem('lzk-ear', '1');
    } else {
      ytEar.cur = 0;
      if (req.cmd === 'forget') localStorage.removeItem('lzk-ear');
    }
    if (req.cmd === 'on') {
      const p = ytFind(req.player, YT_SHORTS) || ytFind(req.any, YT_SHORTS_ANY);
      const v = p && p.querySelector('video');
      let s = null;
      // 이 영상의 소리 줄 — 길이가 같은 것 중 가장 새것(광고·미리 받는 다음 영상과 헷갈리지 않게)
      for (const x of ytEar.list.values()) {
        if (v && x.init && x.ms.readyState !== 'closed' && (x.ms.duration === v.duration || Math.abs(x.ms.duration - v.duration) < 0.05)) s = x;
      }
      if (s && s.id !== ytEar.cur) {
        ytEar.cur = s.id;
        if (s.parts[0] !== s.init) ytEarSend(s, s.init);
        for (const part of s.parts) ytEarSend(s, part);
      }
      out.sid = s ? s.id : 0;
    }
  } catch (err) {
    out.why = String((err && err.message) || err).slice(0, 80);
  }
  document.dispatchEvent(new CustomEvent('lzk-yt-ear-done', { detail: JSON.stringify(out) }));
});
