import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeSetup, buildConfig, chunks, newKey } from './setup.mjs';

const b64url = (s) => Buffer.from(s).toString('base64url');
const ca = '-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n';
const blob = 'DGW1.' + b64url(JSON.stringify({ url: 'https://10.0.0.2:8781', ca, token: 'tok' }));
const key = 'ab'.repeat(32);
const form = { setup: blob, key, dhcp: true, name: 'gw-main', chan: '1' };

test('the setup string from the core', () => {
  assert.deepEqual(decodeSetup(`  ${blob}\n`), { url: 'https://10.0.0.2:8781', ca, token: 'tok' });
  for (const bad of ['', 'hello', 'DGW1.', 'DGW1.@@@', 'DGW2.' + blob.slice(5), 'DGW1.' + b64url('{"url":"https://a"}'),
    'DGW1.' + b64url(JSON.stringify({ url: 'http://a', ca, token: 't' }))]) {
    assert.throws(() => decodeSetup(bad), Error, bad);
  }
});

test('the settings the gateway reads', () => {
  assert.deepEqual(JSON.parse(buildConfig(form)),
    { v: 2, url: 'https://10.0.0.2:8781', ca, token: 'tok', key, ip: 'dhcp', name: 'gw-main', chan: 1 });
  const fixed = JSON.parse(buildConfig({ ...form, dhcp: false, ip: ' 192.168.1.50 ', mask: '255.255.0.0', router: '192.168.1.1', chan: '11' }));
  assert.equal(fixed.ip, '192.168.1.50');
  assert.equal(fixed.mask, '255.255.0.0');
  assert.equal(fixed.router, '192.168.1.1');
  assert.equal(fixed.chan, 11);
  assert.equal('router' in JSON.parse(buildConfig({ ...form, dhcp: false, ip: '10.0.0.9', mask: '255.0.0.0', router: '' })), false);
});

test('mistakes are caught before sending', () => {
  for (const wrong of [{ key: 'ab' }, { key: 'zz'.repeat(32) }, { chan: '14' }, { chan: '' }, { name: 'Gw Main' }, { name: '' },
    { dhcp: false, ip: '10.0.0.999', mask: '255.0.0.0' }, { dhcp: false, ip: '10.0.0.9', mask: '' },
    { dhcp: false, ip: '10.0.0.9', mask: '255.0.0.0', router: 'x' }]) {
    assert.throws(() => buildConfig({ ...form, ...wrong }), Error, JSON.stringify(wrong));
  }
});

test('packets carry offset and total, little-endian', () => {
  const data = Uint8Array.from({ length: 400 }, (_, i) => i & 255);
  const out = chunks(data, 180);
  assert.deepEqual(out.map((p) => p.length), [184, 184, 44]);
  assert.deepEqual([...out[1].slice(0, 4)], [180, 0, 144, 1]);
  assert.deepEqual([...out.flatMap((p) => [...p.slice(4)])], [...data]);
  assert.throws(() => chunks(new Uint8Array(4097), 180));
  assert.throws(() => chunks(new Uint8Array(0), 180));
});

test('a new key is 64 hex digits and differs', () => {
  assert.match(newKey(), /^[0-9a-f]{64}$/);
  assert.notEqual(newKey(), newKey());
});
