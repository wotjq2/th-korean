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
  // 붙는 <script> 는 MutationObserver 로 본다 — 붙인 바로 뒤(마이크로태스크)라 답(네트워크)이 오기 전에 콜백을 감싼다.
  // 예전에는 appendChild·insertBefore 를 바꿔 끼워 페이지의 모든 DOM 붙이기가 우리 함수를 지났고, 그 안에서 난 페이지 오류도
  // 스택에 우리 파일이 찍혀 우리 오류로 보였다(아래 fetch 와 같은 까닭, 2026-12-08).
  try {
    new MutationObserver((list) => {
      for (const m of list) for (const n of m.addedNodes) if (n && n.nodeName === 'SCRIPT') watchScript(n);
    }).observe(document, { childList: true, subtree: true });
  } catch {
    /* 엿보기만 한다 */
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

  // fetch 는 감싸지 않는다(2026-12-08): youku.com 은 재생 정보를 JSONP(<script>)로 받고, fetch 로는 영상 조각(m3u8·mp4)·광고를
  // 받는다. 감싸 두면 넘기기(seek) 때 유쿠가 끊은 조각 요청의 실패를 페이지가 받지 않을 때마다 크롬이 그 오류를 우리 파일
  // (yk-main.js 의 fetch 줄)에 적어, 사용자가 확장 오류로 봤다 — 실패를 받아 두어도 페이지가 이어 붙인 .then 쪽 실패는 못 막는다.
  // 플레이어가 받는 자막 파일은 받기가 끝난 기록(PerformanceObserver — 감싸기 없음)으로 안다.
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (ASS.test(e.name)) showing(e.name);
    }).observe({ type: 'resource', buffered: true });
  } catch {
    /* 엿보기만 한다 */
  }
  // XMLHttpRequest 로 재생 정보(JSON)를 받는 경우(유쿠 판에 따라) — 실패는 이벤트라 '처리 안 된 오류' 가 생기지 않는다
  const X = window.XMLHttpRequest && window.XMLHttpRequest.prototype;
  if (X) {
    const open = X.open;
    const sendX = X.send;
    X.open = function (method, url, ...rest) {
      try {
        this.__lzkYk = UPS.test(String(url || ''));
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
