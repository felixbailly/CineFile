const test = require('node:test'), assert = require('node:assert'), http = require('node:http'), { clips } = require('./clips');
const ask = (port, o, body = '') => new Promise((ok, no) => { const r = http.request({ host: '127.0.0.1', port, method: 'POST', path: '/clip', ...o }, a => { a.resume(); a.on('end', () => ok(a.statusCode)); }); r.on('error', no); r.end(body); });
test('only the extension may send, and only references', async () => {
  const got = [], s = clips({ give: t => got.push(t), port: 0 }); await new Promise(r => s.once('listening', r)); const p = s.address().port, X = { origin: 'chrome-extension://abcdef' }, good = 'CineFile-reference:{"v":1,"pics":[]}';
  assert.equal(await ask(p, { headers: X }, good), 200); assert.equal(await ask(p, { headers: { origin: 'https://evil.test' } }, good), 403); assert.equal(await ask(p, {}, good), 403); assert.equal(await ask(p, { headers: { ...X, host: 'evil.test' } }, good), 403); assert.equal(await ask(p, { headers: X }, 'hello'), 400); assert.equal(await ask(p, { headers: X }, 'CineFile-reference:{'), 400); assert.equal(await ask(p, { headers: X, method: 'GET' }), 404); assert.deepEqual(got, [good]); s.close();
});
