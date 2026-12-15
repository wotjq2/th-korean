// 말풍선·화면 글자 읽기(Tesseract). engine.js 는 스크립트를 돌리려고 window·document·location 을 흉내 내는데,
// 그러면 tesseract.js 가 브라우저인 줄 안다. 그래서 흉내가 없는 따로 된 스레드에서 돌린다.
// 읽을 언어·방식(langs, psm)마다 Tesseract 를 하나씩 띄워 둔다 — LINE 말풍선은 태·한·영 덩어리(6),
// 화면 번역은 영어 한 줄(7)이나 문단(6).
const { parentPort, workerData } = require('worker_threads');
const { createWorker } = require('tesseract.js');

const workers = new Map();
// 화면 자막은 30개 언어 중 영상마다 몇 개를 읽어 본다 — 언어·방식마다 하나씩 띄운 Tesseract(모델마다 수십 MB)가 쌓이지
// 않게, 가장 오래 안 쓴 것부터 닫아 10개까지만 둔다. 영상 자막용(kept)과 나머지(화면 번역·말풍선)는 따로 센다 — 화면 번역의
// 훑어보기가 인식기 열 개를 한꺼번에 띄워 자막용을 밀어내지 않게.
const MAX_WORKERS = 10;
// 5분 동안 안 쓴 인식기는 닫는다 — 화면 번역의 훑어보기 인식기는 글자 모델 열 개를 함께 띄워 메모리를 많이 쓴다(2026-11-19).
const IDLE_MS = 5 * 60 * 1000;
// 영상 자막을 읽는 인식기(keep)는 시간을 재서 닫지 않고 크롬에 맞춘다(사용자 2026-12-15: 크롬이 켜져 있는 동안은 켜 두고, 꺼지면
// 끈다). 다시 띄우는 데 언어마다 0.3~1.2초가 걸려, 쉬다가 처음 튼 영상의 앞 자막들을 놓쳤다. 크롬이 켜지고 꺼진 것은 engine.js
// (chromeWatch)가 {chrome: true/false} 로 알린다. 크롬과 이어 본 적이 없으면(다리가 없는 옛 확장) 알 길이 없으니 한 시간 뒤 닫는다.
// 잰 메모리: 하나에 50MB 쯤 — 중국어 영상은 간체·번체·영어 셋 0.2GB, 열 개를 다 채워도 0.5GB.
const KEEP_MS = 60 * 60 * 1000;
const kept = new Set();
let chrome = false;
const usedAt = new Map();
setInterval(() => {
  const now = Date.now();
  for (const key of [...workers.keys()]) {
    if (kept.has(key) && chrome) continue;
    if (now - (usedAt.get(key) || 0) >= (kept.has(key) ? KEEP_MS : IDLE_MS)) drop(key);
  }
}, 60 * 1000).unref();
function drop(key) {
  const w = workers.get(key);
  workers.delete(key);
  usedAt.delete(key);
  kept.delete(key);
  w.then((x) => x.terminate()).catch(() => {});
}
function get(langs, psm, keep) {
  const key = langs.join('+') + '/' + psm;
  usedAt.set(key, Date.now());
  if (keep) kept.add(key);
  let worker = workers.get(key);
  if (worker) {
    workers.delete(key); // 맨 뒤로(최근에 씀)
    workers.set(key, worker);
  }
  if (!worker) {
    const same = [...workers.keys()].filter((k) => kept.has(k) === !!keep);
    while (same.length >= MAX_WORKERS) drop(same.shift());
  }
  if (!worker) {
    worker = createWorker(langs, 1, { cachePath: workerData.cachePath, logger: () => {} }).then(async (w) => {
      await w.setParameters({ tessedit_pageseg_mode: psm, preserve_interword_spaces: '1' });
      return w;
    });
    worker.catch(() => workers.delete(key));
    workers.set(key, worker);
  }
  return worker;
}

parentPort.on('message', async ({ id, file, langs, psm, keep, chrome: on }) => {
  if (typeof on === 'boolean') {
    chrome = on;
    if (!on) for (const key of [...kept]) if (workers.has(key)) drop(key); // 크롬이 꺼졌다 — 메모리를 바로 돌려준다
    return;
  }
  try {
    const w = await get(langs || ['tha', 'kor', 'eng'], psm || '6', keep);
    const { data } = await w.recognize(file, {}, { blocks: true });
    // 줄마다 확신도를 같이 넘긴다 — 말풍선 테두리를 글자로 읽은 부스러기 줄은 확신도가 낮다.
    const lines = (data.lines || []).map((l) => ({ text: l.text, conf: l.confidence }));
    // 낱말마다 가로 자리 — 화면 자막의 구절 사이 빈칸('扒衣服吧 把他衣服脱了')을 쉼표로 살리는 데 쓴다(engine.js hsJoin).
    const words = [];
    for (const b of data.blocks || [])
      for (const p of b.paragraphs || [])
        for (const l of p.lines || [])
          for (const wd of l.words || []) words.push({ t: wd.text, c: wd.confidence, x0: wd.bbox.x0, x1: wd.bbox.x1, h: wd.bbox.y1 - wd.bbox.y0 });
    parentPort.postMessage({ id, text: data.text || '', conf: data.confidence || 0, lines, words });
  } catch (e) {
    parentPort.postMessage({ id, err: String((e && e.message) || e) });
  }
});
