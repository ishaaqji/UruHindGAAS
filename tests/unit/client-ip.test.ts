import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  isTrustedAddress,
  parseTrustedProxies,
  resolveClientIp,
} from '../../apps/api/src/http/client-ip.js';

describe('trusted proxy client address', () => {
  test('a direct caller cannot choose its identity with X-Forwarded-For', () => {
    const ip = resolveClientIp('203.0.113.5', '1.2.3.4, 5.6.7.8', ['127.0.0.1']);
    assert.equal(ip, '203.0.113.5');
  });

  test('a trusted proxy may name the client, and the rightmost untrusted hop wins', () => {
    const ip = resolveClientIp('127.0.0.1', '198.51.100.7, 10.0.0.2', [
      '127.0.0.1',
      '10.0.0.0/8',
    ]);
    assert.equal(ip, '198.51.100.7');
  });

  test('a client-prepended address is ignored when the proxy appended the real one', () => {
    const ip = resolveClientIp('127.0.0.1', '1.2.3.4, 198.51.100.7', ['127.0.0.1']);
    assert.equal(ip, '198.51.100.7');
  });

  test('IPv4-mapped IPv6 peers match their IPv4 trusted entry', () => {
    assert.equal(resolveClientIp('::ffff:127.0.0.1', '198.51.100.9', ['127.0.0.1']), '198.51.100.9');
  });

  test('a request with no forwarding header keeps its socket address', () => {
    assert.equal(resolveClientIp('127.0.0.1', undefined, ['127.0.0.1']), '127.0.0.1');
    assert.equal(resolveClientIp(null, '1.2.3.4', ['127.0.0.1']), null);
  });

  test('CIDR trust is evaluated, not string-matched', () => {
    assert.equal(isTrustedAddress('10.4.5.6', ['10.0.0.0/8']), true);
    assert.equal(isTrustedAddress('11.4.5.6', ['10.0.0.0/8']), false);
    assert.equal(isTrustedAddress('10.4.5.6', ['10.0.0.0/33']), false);
  });

  test('the default trust list is loopback only', () => {
    assert.deepEqual(parseTrustedProxies(undefined), ['127.0.0.1', '::1']);
    assert.deepEqual(parseTrustedProxies(' 10.0.0.0/8 , 192.168.0.0/16 '), [
      '10.0.0.0/8',
      '192.168.0.0/16',
    ]);
  });
});
