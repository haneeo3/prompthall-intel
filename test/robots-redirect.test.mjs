import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchPublicPage } from '../src/network.mjs';

const ALLOW = { status: 200, body: 'User-agent: *\nDisallow:\n' };
const DENY = { status: 200, body: 'User-agent: *\nDisallow: /\n' };
const redirect = (to, status = 301) => ({ status, headers: { location: to } });

function mock(routes) {
  const calls = [];
  const transport = async url => {
    calls.push(url);
    const r = routes[url];
    if (!r) throw new Error('Unexpected request: ' + url);
    return { status: r.status, headers: r.headers || {}, body: r.body || '', tls: null };
  };
  return { transport, calls };
}

test('robots.txt redirect to https on the same host is followed', async () => {
  const { transport, calls } = mock({
    'http://example.test/robots.txt': redirect('https://example.test/robots.txt'),
    'https://example.test/robots.txt': ALLOW,
    'http://example.test/': { status: 200, body: 'hello' }
  });
  const result = await fetchPublicPage('http://example.test/', { transport });
  assert.equal(result.status, 200);
  assert.equal(result.reason, undefined);
  assert.ok(calls.includes('http://example.test/'));
});

test('http to https page redirect still works after a robots redirect', async () => {
  const { transport } = mock({
    'http://example.test/robots.txt': redirect('https://example.test/robots.txt'),
    'https://example.test/robots.txt': ALLOW,
    'http://example.test/': redirect('https://example.test/'),
    'https://example.test/': { status: 200, body: 'hello' }
  });
  const result = await fetchPublicPage('http://example.test/', { transport });
  assert.equal(result.status, 200);
  assert.equal(result.finalUrl, 'https://example.test/');
});

test('robots.txt redirect from www to the bare domain is followed', async () => {
  const { transport } = mock({
    'http://www.example.test/robots.txt': redirect('https://example.test/robots.txt'),
    'https://example.test/robots.txt': ALLOW,
    'http://www.example.test/': { status: 200, body: 'hello' }
  });
  const result = await fetchPublicPage('http://www.example.test/', { transport });
  assert.equal(result.status, 200);
});

test('a redirected robots.txt that disallows everything still blocks the page', async () => {
  const { transport, calls } = mock({
    'http://example.test/robots.txt': redirect('https://example.test/robots.txt'),
    'https://example.test/robots.txt': DENY
  });
  const result = await fetchPublicPage('http://example.test/', { transport });
  assert.equal(result.reason, 'ROBOTS_DENIED');
  assert.ok(!calls.includes('http://example.test/'));
});

test('robots.txt redirect to another site stays unknown', async () => {
  const { transport, calls } = mock({
    'http://example.test/robots.txt': redirect('https://other.test/robots.txt')
  });
  const result = await fetchPublicPage('http://example.test/', { transport });
  assert.equal(result.reason, 'ROBOTS_UNKNOWN');
  assert.deepEqual(calls, ['http://example.test/robots.txt']);
});

test('robots.txt redirect loop stays unknown', async () => {
  const { transport, calls } = mock({
    'http://example.test/robots.txt': redirect('https://example.test/robots.txt'),
    'https://example.test/robots.txt': redirect('http://example.test/robots.txt')
  });
  const result = await fetchPublicPage('http://example.test/', { transport });
  assert.equal(result.reason, 'ROBOTS_UNKNOWN');
  assert.ok(!calls.includes('http://example.test/'));
});

test('robots.txt redirect to a private address is not followed', async () => {
  const { transport, calls } = mock({
    'http://example.test/robots.txt': redirect('http://127.0.0.1/robots.txt')
  });
  const result = await fetchPublicPage('http://example.test/', { transport });
  assert.equal(result.reason, 'ROBOTS_UNKNOWN');
  assert.equal(calls.length, 1);
});

test('robots.txt redirect with a query string is not followed', async () => {
  const { transport, calls } = mock({
    'http://example.test/robots.txt': redirect('https://example.test/robots.txt?x=1')
  });
  const result = await fetchPublicPage('http://example.test/', { transport });
  assert.equal(result.reason, 'ROBOTS_UNKNOWN');
  assert.equal(calls.length, 1);
});

test('robots.txt redirect to a different path is not followed', async () => {
  const { transport, calls } = mock({
    'http://example.test/robots.txt': redirect('https://example.test/somewhere')
  });
  const result = await fetchPublicPage('http://example.test/', { transport });
  assert.equal(result.reason, 'ROBOTS_UNKNOWN');
  assert.equal(calls.length, 1);
});

test('a 429 after a robots redirect stops the request', async () => {
  const { transport, calls } = mock({
    'http://example.test/robots.txt': redirect('https://example.test/robots.txt'),
    'https://example.test/robots.txt': { status: 429 }
  });
  const result = await fetchPublicPage('http://example.test/', { transport });
  assert.equal(result.status, 429);
  assert.equal(result.reason, 'RATE_LIMITED');
  assert.ok(!calls.includes('http://example.test/'));
});
