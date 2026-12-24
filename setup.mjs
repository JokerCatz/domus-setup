// What the page sends to the gateway. The gateway checks it again (gw_cfg.c);
// the checks here only say what is wrong before a connection is made.

const fail = (why) => { throw new Error(why); };

export function decodeSetup(text) {
  const s = String(text).trim();
  if (!/^DGW1\.[A-Za-z0-9_-]+$/.test(s)) fail('設定字串應該以 DGW1. 開頭');
  let o;
  try {
    const bin = atob(s.slice(5).replace(/-/g, '+').replace(/_/g, '/'));
    o = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
  } catch {
    fail('設定字串不完整');
  }
  const { url, ca, token } = o ?? {};
  if (!String(url).startsWith('https://') || !String(ca).startsWith('-----BEGIN CERTIFICATE-----') || !token) fail('設定字串內容不對');
  return { url, ca, token };
}

const isIp = (s) => /^(\d{1,3}\.){3}\d{1,3}$/.test(s) && s.split('.').every((n) => Number(n) <= 255);

export function buildConfig(form) {
  const { url, ca, token } = decodeSetup(form.setup);
  const key = String(form.key ?? '').trim();
  if (!/^[0-9a-fA-F]{64}$/.test(key)) fail('ESP-NOW 金鑰要 64 個十六進位字元');
  const name = String(form.name ?? '').trim();
  if (!/^[a-z0-9][a-z0-9._-]{0,31}$/.test(name)) fail('名稱只能用小寫英數和 . _ -（最多 32 字）');
  const chan = Number(form.chan);
  if (!Number.isInteger(chan) || chan < 1 || chan > 13) fail('頻道要在 1 到 13');
  const out = { v: 2, url, ca, token, key, ip: 'dhcp', name, chan };
  if (!form.dhcp) {
    const [ip, mask, router] = [form.ip, form.mask, form.router].map((s) => String(s ?? '').trim());
    if (!isIp(ip) || !isIp(mask)) fail('固定位址要填 IP 和遮罩');
    if (router && !isIp(router)) fail('路由位址不對');
    Object.assign(out, { ip, mask }, router ? { router } : {});
  }
  return JSON.stringify(out);
}

// Packets for the write characteristic: u16le offset, u16le total, bytes.
export function chunks(bytes, size) {
  if (!bytes.length || bytes.length > 4096) fail('設定太長');
  const out = [];
  for (let at = 0; at < bytes.length; at += size) {
    const part = bytes.subarray(at, at + size);
    const p = new Uint8Array(4 + part.length);
    new DataView(p.buffer).setUint16(0, at, true);
    new DataView(p.buffer).setUint16(2, bytes.length, true);
    p.set(part, 4);
    out.push(p);
  }
  return out;
}

export function newKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
}
