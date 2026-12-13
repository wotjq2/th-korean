// ---------------------------------------------------------------------------
// 멀티 번역기 — 큰 자료(packs.js) 받기. 받으면서 확장 저장소(OPFS)에 쓰고 sha256 을 맞춰 본다. 받다 끊기면 그 자리부터 잇는다.
//   받는 말: { id, base }   보내는 말: { have } · { done: true } · { fail: 'net' | 'disk' | 'bad', why }
// ---------------------------------------------------------------------------

/* global importScripts, LZK_PACKS, PACK_OK, packDir, packHandle */
'use strict';

if (typeof importScripts === 'function') importScripts('../packs.js');

// 흘려 보내며 재는 SHA-256 (crypto.subtle 은 파일을 통째로 메모리에 올려야 한다 — 0.8 GB)
const SHA_K = new Uint32Array(64);
const SHA_H = new Uint32Array(8);
(() => {
  let n = 0;
  const frac = (x) => Math.floor((x - Math.floor(x)) * 4294967296);
  for (let p = 2; n < 64; p++) {
    let prime = true;
    for (let i = 2; i * i <= p; i++) if (p % i === 0) prime = false;
    if (!prime) continue;
    if (n < 8) SHA_H[n] = frac(Math.sqrt(p));
    SHA_K[n++] = frac(Math.cbrt(p));
  }
})();
class Sha256 {
  constructor() {
    this.h = SHA_H.slice();
    this.w = new Uint32Array(64);
    this.rest = new Uint8Array(64);
    this.n = 0; // rest 에 든 바이트
    this.len = 0;
  }
  block(u, at) {
    const { w, h } = this;
    for (let i = 0; i < 16; i++, at += 4) w[i] = (u[at] << 24) | (u[at + 1] << 16) | (u[at + 2] << 8) | u[at + 3];
    for (let i = 16; i < 64; i++) {
      const x = w[i - 15];
      const y = w[i - 2];
      w[i] = (w[i - 16] + (((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)) + w[i - 7] + (((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10))) | 0;
    }
    let a = h[0] | 0, b = h[1] | 0, c = h[2] | 0, d = h[3] | 0, e = h[4] | 0, f = h[5] | 0, g = h[6] | 0, k = h[7] | 0;
    for (let i = 0; i < 64; i++) {
      const t1 = (k + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & g)) + SHA_K[i] + w[i]) | 0;
      const t2 = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      k = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += k;
  }
  update(u) {
    this.len += u.length;
    let at = 0;
    if (this.n) {
      at = Math.min(64 - this.n, u.length);
      this.rest.set(u.subarray(0, at), this.n);
      this.n += at;
      if (this.n < 64) return;
      this.block(this.rest, 0);
      this.n = 0;
    }
    for (; at + 64 <= u.length; at += 64) this.block(u, at);
    this.rest.set(u.subarray(at));
    this.n = u.length - at;
  }
  hex() {
    const end = new Uint8Array(this.n < 56 ? 64 : 128);
    end.set(this.rest.subarray(0, this.n));
    end[this.n] = 0x80;
    const v = new DataView(end.buffer);
    v.setUint32(end.length - 8, Math.floor(this.len / 536870912));
    v.setUint32(end.length - 4, (this.len * 8) >>> 0);
    for (let i = 0; i < end.length; i += 64) this.block(end, i);
    return [...this.h].map((x) => x.toString(16).padStart(8, '0')).join('');
  }
}

const STALL_MS = 45000; // 이만큼 한 바이트도 안 오면 끊고 그 자리부터 다시
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = (kind, why) => Object.assign(new Error(why || kind), { kind });

// 파일 하나: 있는 데까지 이어 받고 맞춰 본다. seen(n) = 이 파일을 여기까지 받았다, ctx.got = 이번에 새로 받은 바이트
async function getOne(dir, base, [rel, size, sha], seen, ctx) {
  const h = await dir(rel);
  const stop = new AbortController();
  let timer = 0;
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => stop.abort(), STALL_MS);
  };
  try {
    const hash = new Sha256();
    let at = h.getSize();
    if (at > size) {
      h.truncate(0);
      at = 0;
    }
    const buf = new Uint8Array(1 << 20);
    for (let p = 0; p < at; ) {
      const n = h.read(buf.subarray(0, Math.min(buf.length, at - p)), { at: p });
      if (!n) {
        at = p;
        break;
      }
      hash.update(buf.subarray(0, n));
      p += n;
      seen(p);
    }
    if (at < size) {
      alive();
      const r = await fetch(base + rel, { signal: stop.signal, headers: at ? { Range: `bytes=${at}-` } : {}, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (r.status !== (at ? 206 : 200)) {
        if (r.body) r.body.cancel().catch(() => {});
        if (at && r.status === 200) h.truncate(0); // 이어 받기가 안 되는 서버 — 처음부터
        throw fail('net', `HTTP ${r.status}`);
      }
      const rd = r.body.getReader();
      let flushed = at;
      for (;;) {
        const { done, value } = await rd.read();
        if (done) break;
        alive();
        if (at + value.length > size) {
          rd.cancel().catch(() => {});
          h.truncate(0);
          throw fail('bad', `${rel}: 너무 김`);
        }
        try {
          if (h.write(value, { at }) !== value.length) throw fail('disk', 'write');
        } catch (e) {
          throw e.kind ? e : fail('disk', String(e && e.message));
        }
        hash.update(value);
        at += value.length;
        ctx.got += value.length;
        if (at - flushed > 1 << 24) {
          h.flush();
          flushed = at;
        }
        seen(at);
      }
      h.flush();
      if (at < size) throw fail('net', '받다 끊김');
    }
    if (hash.hex() !== sha) {
      h.truncate(0);
      throw fail('bad', `${rel}: sha256`);
    }
  } finally {
    clearTimeout(timer);
    h.close();
  }
}

async function getPack(id, base, post) {
  const p = LZK_PACKS[id];
  const dir = async (rel) => (await packHandle(id, rel, true)).createSyncAccessHandle();
  await packDir(id, true);
  let before = 0;
  let said = 0;
  let late = 0;
  const seen = (n) => {
    clearTimeout(late);
    if (Date.now() - said < 300) late = setTimeout(seen, 300, n); // 마지막 것은 꼭 알린다
    else {
      said = Date.now();
      post({ have: before + n });
    }
  };
  for (const f of p.files) {
    for (let tries = 0; ; tries++) {
      const ctx = { got: 0 };
      try {
        await getOne(dir, base || p.base, f, seen, ctx);
        break;
      } catch (e) {
        const kind = e.kind || (e.name === 'QuotaExceededError' ? 'disk' : 'net');
        if (kind === 'net' && ctx.got > 1 << 22) tries = 0; // 한참 받다가 끊긴 것 — 그 자리부터 다시(내용이 틀린 것은 한 번만 더)
        if (kind === 'disk' || tries >= (kind === 'bad' ? 1 : 5)) throw fail(kind, String(e.message).slice(0, 200));
        await wait([1000, 3000, 8000, 15000, 30000][tries] || 30000);
      }
    }
    clearTimeout(late);
    before += f[1];
    post({ have: before });
  }
  const ok = await dir(PACK_OK);
  ok.truncate(0);
  ok.write(new TextEncoder().encode(p.v), { at: 0 });
  ok.flush();
  ok.close();
}

if (typeof importScripts === 'function') {
  self.onmessage = ({ data }) => {
    getPack(data.id, data.base, (m) => self.postMessage(m)).then(
      () => self.postMessage({ done: true }),
      (e) => self.postMessage({ fail: e.kind || 'net', why: String(e.message) })
    );
  };
}
