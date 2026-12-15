// 시험용 번역 도우미(127.0.0.1:38291) 흉내 — content.js 앞(gm.js 뒤)에 붙는다(build.js --test-prelude).
// 이 PC 에 진짜 도우미가 켜져 있어도 시험은 그쪽에 묻지 않는다.
//   /caption → 화면 자막 그림을 읽는 도우미(ocr: 1), 크롬 실시간 자막은 없음
//   /ocr     → 잘라 보낸 그림을 '읽은' 글: 스크립트가 그림을 자를 때(hsCrop → btoa) 페이지가 그리던 줄(html[data-test-sub])
//              — 짧게 스친 줄을 미리 잘라 두었다가 나중에 읽혀도 그때의 줄이 나온다. 빈 줄이면 '자막 아님'.
(() => {
  const realGM = GM_xmlhttpRequest;
  const realBtoa = btoa;
  const crops = new Map();
  const key = (px) => `${px.length}:${px.slice(-64)}`;
  btoa = function (s) {
    const r = realBtoa(s);
    if (s.length > 1000) crops.set(key(r), document.documentElement.getAttribute('data-test-sub') || '');
    return r;
  };
  GM_xmlhttpRequest = function (o) {
    const u = String((o && o.url) || '');
    if (!u.startsWith('http://127.0.0.1:38291/')) return realGM(o);
    const reply = (obj) => setTimeout(() => o.onload && o.onload({ status: 200, responseText: JSON.stringify(obj) }), 80);
    if (/\/caption$/.test(u)) return reply({ ocr: 1, on: false, text: '', age: 1e9 });
    if (/\/ocr$/.test(u)) {
      let text = '';
      try {
        const j = JSON.parse(o.data);
        // 미리 깨우기(hsWarm) — 자막이 아니다. 언어와, 그때까지 자막을 읽은 횟수를 적어 둔다
        if (j.warm) {
          document.documentElement.setAttribute('data-test-warm', `${j.langs.join(',')}|${document.documentElement.getAttribute('data-test-ocr') || 0}`);
          return reply({ ocr: 1, ok: false, text: '', conf: 0 });
        }
        const px = j.px || '';
        text = crops.has(key(px)) ? crops.get(key(px)) : document.documentElement.getAttribute('data-test-sub') || '';
      } catch {
        text = '';
      }
      document.documentElement.setAttribute('data-test-ocr', String(Number(document.documentElement.getAttribute('data-test-ocr') || 0) + 1));
      return reply(text ? { ocr: 1, ok: true, text, lang: 'zh-CN', conf: 92 } : { ocr: 1, ok: false, text: '', conf: 0 });
    }
    return reply({});
  };
})();
