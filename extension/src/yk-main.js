// ---------------------------------------------------------------------------
// 멀티 번역기 — 유쿠(youku.tv 해외판 · youku.com) 페이지 쪽(world: MAIN)에서 도는 작은 부분.
// 사용자(2026-12-07): 유쿠에는 한국어·외국어 자막이 있는 영상이 많다 — 유쿠에서도 기능을 쓰게 해 달라.
// 유쿠 플레이어는 영상마다 재생 정보(mtop.youku.play.ups.appinfo.get, JSONP)를 받는데, 그 답의 data.data.subtitle 에
// 그 영상의 자막이 언어별로 다 있다(ASS 파일 주소, sub.ykimg.com):
//   { subtitle_lang: 'default'|'cht'|'en'|'kr'|'po'…, subtitle_info_code: ['chs'], subtitle_info: ['中文'], url, auto_translation?: true }
// auto_translation 이 true 인 것은 유쿠의 AI 기계 번역이다(2026-12-07 Beyond Time's Gaze: 한국어 Auto-translation).
// 그 답은 페이지 쪽 JSONP 콜백에서만 보인다 — 여기서 살짝 엿봐(답은 그대로 둔다) 영상 id → 자막 목록만 골라
// 번역 스크립트(확장의 격리된 쪽)에 문서 이벤트로 넘긴다:
//   'lzk-yk-items' detail = JSON { vid: { caps: [{ code, name, url, auto }], title } }
//   'lzk-yk-sub'   detail = 유쿠 플레이어가 지금 받아 띄우는 자막 파일 주소(언어를 바꾸면 새로)
//   스크립트가 'lzk-yk-ask' 를 보내면 지금까지 모은 것을 모두 다시 보낸다(스크립트가 늦게 뜬 경우).
// 자막 파일은 여기서 받지 않는다 — 주소만 넘기고 스크립트가 받는다.
// ---------------------------------------------------------------------------

(() => {
  const items = new Map(); // 영상 id(encodeid, XNjU…==) → { caps, title }
  const MAX = 200;
  const UPS = /mtop\.youku\.play\.ups\.appinfo\.get|\/ups\/get\.json/;

  function send(obj) {
    try {
      document.dispatchEvent(new CustomEvent('lzk-yk-items', { detail: JSON.stringify(obj) }));
    } catch {
      /* 문서가 아직 없다 — 스크립트가 'lzk-yk-ask' 로 다시 묻는다 */
    }
  }

  function take(json) {
    const d = json && json.data && (json.data.data || json.data);
    const video = d && d.video;
    const subs = d && d.subtitle;
    if (!video || !Array.isArray(subs)) return;
    const vid = String(video.encodeid || video.encodeId || video.id || '');
    if (!vid) return;
    const caps = [];
    for (const s of subs) {
      const url = s && typeof s.url === 'string' ? s.url.replace(/^http:\/\//, 'https://') : '';
      if (!url) continue;
      const code = String((Array.isArray(s.subtitle_info_code) && s.subtitle_info_code[0]) || s.subtitle_lang || '');
      caps.push({ code, name: String((Array.isArray(s.subtitle_info) && s.subtitle_info[0]) || ''), url, auto: !!s.auto_translation });
    }
    items.delete(vid);
    items.set(vid, { caps, title: String(video.title || '').slice(0, 200) });
    while (items.size > MAX) items.delete(items.keys().next().value);
    send({ [vid]: items.get(vid) });
  }

  const parseText = (text) => {
    if (typeof text !== 'string' || !text.includes('subtitle')) return;
    const i = text.indexOf('{');
    const j = text.lastIndexOf('}');
    if (i < 0 || j <= i) return;
    try {
      take(JSON.parse(text.slice(i, j + 1))); // JSONP 는 콜백 이름( … ) 을 떼고
    } catch {
      /* JSON 이 아니다 */
    }
  };

  // JSONP: <script src="…ups.appinfo.get…callback=mtopjsonp3"> 를 붙이는 순간 그 콜백을 한 겹 감싼다.
  function watchScript(el) {
    try {
      if (!el || el.tagName !== 'SCRIPT') return;
      const src = String(el.src || '');
      if (!UPS.test(src)) return;
      const m = /[?&]callback=([\w$]+)/.exec(src);
      const cb = m && m[1];
      const orig = cb && window[cb];
      if (typeof orig !== 'function' || orig.__lzkYk) return;
      const wrap = function (...args) {
        try {
          take(args[0]);
        } catch {
          /* 엿보기만 한다 */
        }
        return orig.apply(this, args);
      };
      wrap.__lzkYk = true;
      window[cb] = wrap;
    } catch {
      /* 엿보기만 한다 — 유쿠 동작은 그대로 */
    }
  }
  const N = window.Node && window.Node.prototype;
  if (N) {
    const append = N.appendChild;
    const insert = N.insertBefore;
    N.appendChild = function (child) {
      watchScript(child);
      return append.call(this, child);
    };
    N.insertBefore = function (child, ref) {
      watchScript(child);
      return insert.call(this, child, ref);
    };
  }

  // 유쿠 플레이어가 지금 띄우려고 받는 자막 파일(언어를 바꾸면 새로 받는다) — 같은 내 언어 자막을 겹쳐 띄우지 않으려고.
  const ASS = /\/\/sub\.ykimg\.com\/[^?#]+\.ass/;
  const showing = (url) => {
    try {
      document.dispatchEvent(new CustomEvent('lzk-yk-sub', { detail: url }));
    } catch {
      /* 엿보기만 한다 */
    }
  };

  // fetch·XMLHttpRequest 로 받는 경우(JSON) — youku.com 국내판 등
  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = function (...args) {
      const p = origFetch.apply(this, args);
      // 페이지가 보내기만 하고 결과를 버리는 요청(통계 등)이 막혀 실패하면, 크롬은 그 실패를 이 줄(우리 파일)의 '처리 안 된
      // 오류(Uncaught (in promise) TypeError: Failed to fetch)' 로 적는다 — 사용자가 유쿠에서 우리 오류로 봤다(2026-12-08).
      // 원래 답은 그대로 돌려주고 실패만 여기서도 받아 둔다(페이지가 이어 붙인 .then·await 의 실패는 그대로 페이지에 간다).
      if (p && typeof p.catch === 'function') p.catch(() => {});
      try {
        const a = args[0];
        const url = String((a && a.url) || a || '');
        if (ASS.test(url)) showing(url);
        if (UPS.test(url)) {
          p.then((r) => {
            try {
              if (r && r.ok) r.clone().text().then(parseText, () => {});
            } catch {
              /* 이미 읽힌 답 */
            }
          }, () => {});
        }
      } catch {
        /* 엿보기만 한다 */
      }
      return p;
    };
  }
  const X = window.XMLHttpRequest && window.XMLHttpRequest.prototype;
  if (X) {
    const open = X.open;
    const sendX = X.send;
    X.open = function (method, url, ...rest) {
      try {
        this.__lzkYk = UPS.test(String(url || ''));
        if (ASS.test(String(url || ''))) showing(String(url));
      } catch {
        this.__lzkYk = false;
      }
      return open.call(this, method, url, ...rest);
    };
    X.send = function (...args) {
      if (this.__lzkYk) {
        this.addEventListener('load', () => {
          try {
            if (this.responseType === '' || this.responseType === 'text') parseText(this.responseText);
            else if (this.responseType === 'json' && this.response) take(this.response);
          } catch {
            /* 엿보기만 한다 */
          }
        });
      }
      return sendX.apply(this, args);
    };
  }

  document.addEventListener('lzk-yk-ask', () => {
    if (items.size) send(Object.fromEntries(items));
  });
})();
