import test from 'node:test';
import assert from 'node:assert/strict';
import { buildConfig, chunks, newKey } from './setup.mjs';

const key = 'ab'.repeat(32);
const form = { url: ' https://10.0.0.2:8781/ ', key, dhcp: true, name: 'gw-main', chan: '1' };

test('the settings the gateway reads: an address, no secret from the core', () => {
  assert.deepEqual(JSON.parse(buildConfig(form)),
    { v: 2, url: 'https://10.0.0.2:8781', key, ip: 'dhcp', name: 'gw-main', chan: 1 });
  const fixed = JSON.parse(buildConfig({ ...form, dhcp: false, ip: ' 192.168.1.50 ', mask: '255.255.0.0', router: '192.168.1.1', chan: '11' }));
  assert.equal(fixed.ip, '192.168.1.50');
  assert.equal(fixed.mask, '255.255.0.0');
  assert.equal(fixed.router, '192.168.1.1');
  assert.equal(fixed.chan, 11);
  assert.equal('router' in JSON.parse(buildConfig({ ...form, dhcp: false, ip: '10.0.0.9', mask: '255.0.0.0', router: '' })), false);
});

test('mistakes are caught before sending', () => {
  for (const wrong of [{ url: '' }, { url: 'http://10.0.0.2:8780' }, { url: 'https://' }, { url: 'https://a b' },
    { url: 'https://' + 'a'.repeat(90) },
    { key: 'ab' }, { key: 'zz'.repeat(32) }, { chan: '14' }, { chan: '' }, { name: 'Gw Main' }, { name: '' },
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
