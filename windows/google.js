/* Signing in to Google and talking to its calendar. The key stays here, scrambled by the computer's own keychain; the page only gets answers. */
const http = require('node:http'), fs = require('node:fs'), { randomBytes, createHash } = require('node:crypto');
const SCOPES = ['calendar.app.created', 'calendar.calendarlist.readonly', 'calendar.events.readonly'].map(s => 'https://www.googleapis.com/auth/' + s).join(' '), API = 'https://www.googleapis.com/calendar/v3', TOKEN = 'https://oauth2.googleapis.com/token';
const PATHS = /^\/(users\/me\/calendarList|calendars|calendars\/[^/?#]+(\/events(\/[^/?#]+)?)?)$/, METHODS = new Set(['GET', 'POST', 'PATCH', 'DELETE']), b64 = b => b.toString('base64url');
function google({ file, id, secret, open, lock, unlock, fetch, wait = 300000 }) {
  const read = () => { try { return JSON.parse(unlock(fs.readFileSync(file))); } catch { return {}; } }, write = o => fs.writeFileSync(file, lock(JSON.stringify(o)), { mode: 0o600 }), who = u => { if (typeof u !== 'string' || !/^[\w-]{1,80}$/.test(u)) throw new Error('user'); return 'u:' + u; }, live = new Map(); let going = null;
  const ask = async form => { const r = await fetch(TOKEN, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: id, ...(secret ? { client_secret: secret } : {}), ...form }).toString() }), d = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(d.error || 'HTTP ' + r.status), { code: d.error }); return d; };
  const forget = u => { const all = read(); delete all[who(u)]; write(all); live.delete(u); };
  function connect(u) {
    who(u); going?.stop(); return new Promise((yes, no) => {
      const verifier = b64(randomBytes(48)), state = b64(randomBytes(24)); let back = '', over = false; const end = (f, v) => { if (over) return; over = true; clearTimeout(timer); srv.close(); srv.closeAllConnections?.(); if (going === me) going = null; f(v); }, timer = setTimeout(() => end(no, new Error('timeout')), wait), me = { stop: () => end(no, new Error('stopped')) }; going = me;
      const srv = http.createServer(async (q, a) => {
        const at = new URL(q.url, 'http://127.0.0.1'), say = (t, s = 200) => { a.writeHead(s, { 'content-type': 'text/html; charset=utf-8', connection: 'close' }); a.end('<!doctype html><meta name="viewport" content="width=device-width"><title>CineFile</title><body style="font:18px system-ui;display:grid;place-items:center;height:90vh;margin:0;text-align:center"><p>' + t); };
        if (at.pathname !== '/' || at.searchParams.get('state') !== state) return say('Nothing here.', 404); if (at.searchParams.get('error')) { say('CineFile wasn’t connected. You can close this tab.'); return end(no, new Error('denied')); }
        try { const t = await ask({ grant_type: 'authorization_code', code: at.searchParams.get('code') || '', code_verifier: verifier, redirect_uri: back }); if (!t.refresh_token) throw new Error('no key'); if (SCOPES.split(' ').some(s => !String(t.scope).split(' ').includes(s))) throw new Error('denied'); const all = read(); all[who(u)] = t.refresh_token; write(all); live.set(u, { t: t.access_token, till: Date.now() + (t.expires_in - 60) * 1000 }); say('<b>CineFile is connected.</b><br>You can close this tab and go back to the app.'); end(yes, true); } catch (e) { say('That didn’t work. Go back to CineFile and try again.' + (e.message === 'denied' ? '<br>Tick every box when Google asks.' : '')); end(no, e); }
      });
      srv.on('error', e => end(no, e)); srv.listen(0, '127.0.0.1', () => { back = 'http://127.0.0.1:' + srv.address().port + '/'; open('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: id, redirect_uri: back, response_type: 'code', scope: SCOPES, state, code_challenge: b64(createHash('sha256').update(verifier).digest()), code_challenge_method: 'S256', access_type: 'offline', prompt: 'consent' })); });
    });
  }
  async function key(u, fresh) { const l = live.get(u); if (l && !fresh && l.till > Date.now()) return l.t; const r = read()[who(u)]; if (!r) throw new Error('signin'); try { const t = await ask({ grant_type: 'refresh_token', refresh_token: r }); live.set(u, { t: t.access_token, till: Date.now() + (t.expires_in - 60) * 1000 }); return t.access_token; } catch (e) { if (e.code === 'invalid_grant') { forget(u); throw new Error('signin'); } throw e; } }
  async function call(u, method, path, query, body) {
    if (!METHODS.has(method) || typeof path !== 'string' || !PATHS.test(path) || /(^|\/)(\.|%2e){1,2}(\/|$)/i.test(path)) throw new Error('not allowed'); const url = API + path + (query ? '?' + new URLSearchParams(query) : '');
    for (let n = 0; ; n++) { const r = await fetch(url, { method, headers: { authorization: 'Bearer ' + await key(u, n === 1), ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); if (r.status === 401 && n === 0) continue; if ((r.status === 429 || r.status >= 500) && n < 3) { await new Promise(q => setTimeout(q, 1000 * 2 ** n)); continue; } const t = await r.text(); let data = null; try { data = t ? JSON.parse(t) : null; } catch { } return { status: r.status, data }; }
  }
  async function disconnect(u) { const r = read()[who(u)]; forget(u); if (r) await fetch('https://oauth2.googleapis.com/revoke?' + new URLSearchParams({ token: r }), { method: 'POST' }).catch(() => { }); return true; }
  return { status: u => ({ ready: !!id, on: !!id && !!read()[who(u)] }), connect, disconnect, call };
}
module.exports = { google };
