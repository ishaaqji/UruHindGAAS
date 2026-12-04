import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { hashPassword, verifyPassword } from '@gaas/auth/password';
import { generateSessionToken, hashToken } from '@gaas/auth/token';
import { hasPermission, requirePermission } from '@gaas/auth/rbac';
import { canonicalJson } from '@gaas/shared/canonical';

describe('password hashing', () => {
  test('a hash verifies and a different password does not', async () => {
    const hash = await hashPassword('correct horse 42');
    assert.match(hash, /^scrypt\$16384\$8\$1\$/);
    assert.equal(await verifyPassword('correct horse 42', hash), true);
    assert.equal(await verifyPassword('correct horse 43', hash), false);
  });

  test('the same password hashes differently every time (salted)', async () => {
    const a = await hashPassword('correct horse 42');
    const b = await hashPassword('correct horse 42');
    assert.notEqual(a, b);
    assert.equal(await verifyPassword('correct horse 42', b), true);
  });

  test('a missing or corrupt hash never authenticates', async () => {
    assert.equal(await verifyPassword('anything 123', null), false);
    assert.equal(await verifyPassword('anything 123', 'not-a-hash'), false);
    assert.equal(await verifyPassword('anything 123', 'scrypt$x$y$z$a$b'), false);
  });
});

describe('session tokens', () => {
  test('tokens are long, unique and hashed with sha256', () => {
    const a = generateSessionToken();
    const b = generateSessionToken();
    assert.notEqual(a, b);
    assert.ok(a.length >= 43);
    assert.match(a, /^[A-Za-z0-9_-]+$/);
    assert.match(hashToken(a), /^[0-9a-f]{64}$/);
    assert.notEqual(hashToken(a), a);
  });
});

describe('canonical json', () => {
  test('key order does not change the digest input', () => {
    const left = canonicalJson({ b: 1, a: { d: [1, 2], c: true } });
    const right = canonicalJson({ a: { c: true, d: [1, 2] }, b: 1 });
    assert.equal(left, right);
  });

  test('undefined fields are dropped, so optional payload keys cannot drift', () => {
    assert.equal(canonicalJson({ a: 1, b: undefined }), '{"a":1}');
  });
});

describe('rbac', () => {
  test('permission checks are exact', () => {
    assert.equal(hasPermission(['task.read'], 'task.read'), true);
    assert.equal(hasPermission(['task.read'], 'org.manage'), false);
    assert.throws(() => requirePermission([], 'org.manage'), /missing permission/);
  });

  test('a missing permission is a 403, not a 400', () => {
    try {
      requirePermission(['task.read'], 'audit.read');
      assert.fail('should have thrown');
    } catch (error) {
      const httpError = error as { status: number; code: string };
      assert.equal(httpError.status, 403);
      assert.equal(httpError.code, 'insufficient_permission');
    }
  });
});
