// npm run build && npm test
const { spawn } = require('child_process');
const assert = require('assert');

const srv = spawn(process.execPath, [__dirname + '/server.js'], { env: { ...process.env, PORT: '0', SPIN_MS: '200', ADMIN_KEY: 'test-admin-key' } });
const TAU = Math.PI * 2;
srv.stderr.pipe(process.stderr);
srv.on('exit', code => { if (code) process.exitCode = 1; });

srv.stdout.once('data', async out => {
  const base = 'http://localhost:' + String(out).match(/:(\d+)/)[1];
  const abort = new AbortController();
  try {
    const post = (p, body, token) => fetch(base + p, { method: 'POST', headers: { 'X-Host-Token': token || '' }, body });
    const { code, token } = await (await post('/api/rooms', '{"names":["a","b","c"]}')).json();
    const url = `/api/rooms/${code}`;

    const join = (body, token) => post(url + '/join', JSON.stringify(body), token);
    const host = (await (await join({}, token)).json()).id;
    assert.strictEqual((await fetch(base + url + '/events')).status, 403);
    const reader = (await fetch(base + url + '/events?m=' + host, { signal: abort.signal })).body.getReader();
    let buf = '';
    const next = async () => {
      while (!buf.includes('\n\n')) buf += new TextDecoder().decode((await reader.read()).value);
      const i = buf.indexOf('\n\n'), msg = buf.slice(6, i);
      buf = buf.slice(i + 2);
      return JSON.parse(msg);
    };
    assert.strictEqual((await next()).viewers, 1);

    assert.strictEqual((await post(url + '/spin', '{"names":["a","b"]}', 'wrong')).status, 403);
    assert.strictEqual((await post(url + '/spin', '{"names":["a"]}', token)).status, 400);
    assert.strictEqual((await post(url + '/spin', 'null', token)).status, 400);
    assert.strictEqual((await post(url + '/spin', '{bad', token)).status, 400);

    const names = ['a', 'b', 'c', 'd', 'e'];
    assert.strictEqual((await post(url + '/spin', JSON.stringify({ names }), token)).status, 200);
    assert.strictEqual((await post(url + '/names', '{"names":[]}', token)).status, 409);
    const spinning = await next();
    const done = await next();
    // The slice under the pointer must be the announced winner.
    const slice = Math.floor(((TAU - (done.rotation % TAU)) % TAU) / (TAU / names.length));
    assert.strictEqual(slice, spinning.spin.winner);
    assert.strictEqual(done.last.name, names[slice]);
    assert.strictEqual(done.history[0].name, names[slice]);
    assert.strictEqual((await post(url + '/pick', '{"pick":"d"}', 'wrong')).status, 403);
    for (const pick of ['d', 'b', 'e']) {
      assert.strictEqual((await (await post(url + '/pick', JSON.stringify({ pick }), token)).json()).pick, pick);
      await post(url + '/spin', JSON.stringify({ names }), token);
      const state = await next();
      assert.strictEqual(names[state.spin.winner], pick);
      assert.ok(!JSON.stringify(state).includes('pick'));
      await next();
      assert.strictEqual((await (await post(url + '/pick', '{}', token)).json()).pick, null);
    }
    assert.strictEqual((await join({ name: '  ' })).status, 400);
    const guest = (await (await join({ name: 'Lan  Anh' })).json()).id;
    assert.strictEqual((await join({ name: 'lan anh' })).status, 409);
    assert.strictEqual((await join({ name: 'Lan Anh', id: guest })).status, 200);
    await fetch(base + url + '/events?m=' + guest, { signal: abort.signal });
    assert.deepStrictEqual((await next()).members, [{ name: 'Lan Anh', canSpin: false }]);
    const spinAs = id => fetch(base + url + '/spin', { method: 'POST', headers: { 'X-Member': id }, body: '{"names":["x","y"]}' });
    assert.strictEqual((await spinAs(guest)).status, 403);
    assert.strictEqual((await post(url + '/allow', '{"name":"Lan Anh","allow":true}', 'wrong')).status, 403);
    assert.strictEqual((await post(url + '/allow', '{"name":"Lan Anh","allow":true}', token)).status, 200);
    assert.strictEqual((await next()).members[0].canSpin, true);
    assert.strictEqual((await spinAs(guest)).status, 200);
    assert.deepStrictEqual((await next()).names, names);
    await next();
    assert.strictEqual((await fetch(base + '/r/' + code)).status, 200);
    const asAdmin = (path, key) => post(url + path, JSON.stringify({ key, pick: 'a' }));
    assert.strictEqual((await asAdmin('/pick', 'nope')).status, 403);
    assert.strictEqual((await asAdmin('/pick', 'test-admin-key')).status, 200);
    assert.strictEqual((await asAdmin('/spin', 'test-admin-key')).status, 403);
    for (let i = 0; i < 20; i++) await asAdmin('/pick', 'nope');
    assert.strictEqual((await asAdmin('/pick', 'test-admin-key')).status, 403);
    assert.strictEqual((await fetch(base + '/api/rooms/ZZZZZZ/events')).status, 404);
    // Static files: Angular routes fall back to the page, nothing outside the build is readable.
    assert.match(await (await fetch(base + '/r/' + code)).text(), /<app-root>/);
    assert.strictEqual((await fetch(base + '/missing.js')).status, 404);
    assert.strictEqual((await fetch(base + '/..%2F..%2Fpackage.json')).status, 404);
    console.log('OK');
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    abort.abort();
    srv.kill();
  }
});
