/* Takes pictures from the CineFile browser extension, on this computer only. Nothing else may knock: websites can't, because their address gives them away. */
const http = require('node:http'), PORT = 47615, MARK = 'CineFile-reference:', MAX = 90e6;
function clips({ give, port = PORT }) {
  const srv = http.createServer((q, a) => {
    const end = (s, o) => { a.writeHead(s, { 'content-type': 'application/json', connection: 'close' }); a.end(JSON.stringify(o)); }, own = /^(chrome|moz)-extension:\/\/[\w-]+$/.test(q.headers.origin || ''), here = [`127.0.0.1:${srv.address()?.port}`, `localhost:${srv.address()?.port}`].includes(q.headers.host);
    if (!own || !here) { q.resume(); return end(403, { ok: false }); } if (q.method !== 'POST' || q.url !== '/clip') { q.resume(); return end(404, { ok: false }); }
    let n = 0, out = false; const l = []; q.on('data', b => { if (out) return; n += b.length; if (n > MAX) { out = true; l.length = 0; return end(413, { ok: false }); } l.push(b); }); q.on('end', () => { if (out) return; const t = Buffer.concat(l).toString('utf8'); if (!t.startsWith(MARK)) return end(400, { ok: false }); try { JSON.parse(t.slice(MARK.length)); } catch { return end(400, { ok: false }); } end(200, { ok: !!give(t) }); });
  }); srv.on('error', e => console.warn('Clips', e.message)); srv.listen(port, '127.0.0.1'); return srv;
}
module.exports = { clips, PORT };
