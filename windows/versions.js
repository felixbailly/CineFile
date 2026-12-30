/* Which CineFile.html to open, and getting a new one. A new version is used only if it arrived whole;
   if it doesn't open properly, the one before it comes back the next time the app starts. */
const fs = require('node:fs'), path = require('node:path'), { createHash } = require('node:crypto');
const V = /^\d+(\.\d+){0,2}$/, newer = (a, b) => { const p = v => String(v || '0').split('.').map(Number), x = p(a), y = p(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
const versionOf = html => html.match(/const APP_V = '(\d+\.\d+\.\d+)'/)?.[1] || '0', sha = b => createHash('sha256').update(b).digest('hex');
function versions({ dir, bundled, home, shell, fetch }) {
  const at = path.join(dir, 'versions.json'), file = v => path.join(dir, 'CineFile-' + v + '.html');
  const read = () => { try { return JSON.parse(fs.readFileSync(at, 'utf8')); } catch { return {}; } }, write = s => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(at + '.new', JSON.stringify(s)); fs.renameSync(at + '.new', at); };
  let now = null;
  /* s = { use, before, tries, ok } */
  function open() {
    let s = read(); const own = fs.readFileSync(bundled, 'utf8');
    if (s.use && !s.ok && (s.tries || 0) >= 2) { s = s.before ? { use: s.before, ok: true, bad: s.use } : { bad: s.use }; write(s); }
    if (s.use && V.test(s.use) && newer(s.use, versionOf(own))) try { const b = fs.readFileSync(file(s.use)); if (sha(b) !== s.sha && s.sha) throw new Error('changed'); if (!s.ok) write({ ...s, tries: (s.tries || 0) + 1 }); return now = b.toString('utf8'); } catch (e) { console.error(e); }
    return now = own;
  }
  const ready = () => { const s = read(); if (s.use && !s.ok) write({ ...s, ok: true, tries: 0 }); };
  async function update() {
    const get = async f => { const r = await fetch(new URL(f, home).href + '?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status); return Buffer.from(await r.arrayBuffer()); };
    const v = JSON.parse((await get('version.json')).toString('utf8')); if (!V.test(v.version || '')) throw new Error('version'); if (newer(v.needs, shell)) throw new Error('The app itself has to be installed again.'); if (!newer(v.version, versionOf(now || open()))) return false;
    const b = await get('CineFile.html'); if (sha(b) !== v.sha256 || versionOf(b.toString('utf8')) !== v.version) throw new Error('The file did not arrive whole.');
    const s = read(); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file(v.version), b); write({ use: v.version, sha: v.sha256, before: s.ok ? s.use : s.before, ok: false, tries: 0 });
    for (const f of fs.readdirSync(dir)) if (/^CineFile-.*\.html$/.test(f) && ![v.version, read().before].some(x => x && f === path.basename(file(x)))) fs.rmSync(path.join(dir, f), { force: true });
    return true;
  }
  return { open, ready, update };
}
module.exports = { versions, newer, versionOf };
