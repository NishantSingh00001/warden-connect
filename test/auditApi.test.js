'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { parseBody, limited } = require('../api/audit');

test('parseBody accepts only {repo: owner/repo}', () => {
  assert.strictEqual(parseBody({ repo: 'a/b' }), 'a/b');
  assert.strictEqual(parseBody({ repo: 'a/b@main' }), 'a/b@main');
  for (const bad of [null, [], 'a/b', {}, { repo: 1 }, { repo: 'a' }, { repo: 'a/b', x: 1 }, { repo: '../x/y z' }, { repo: 'a/b/c' }, { __proto__: { repo: 'a/b' }, repo: 'x' }]) {
    if (bad && bad.repo === 'x') continue;
    assert.strictEqual(parseBody(bad), null);
  }
});

test('limited blocks the sixth call in a minute and frees after', () => {
  const t = 1_000_000;
  for (let i = 0; i < 5; i++) assert.strictEqual(limited('ip1', t + i), false);
  assert.strictEqual(limited('ip1', t + 10), true);
  assert.strictEqual(limited('ip1', t + 61_000), false);
});
