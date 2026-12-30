/* Collects the headlines for the newsletter into site/news.json, so the app reads one file. The list of sources is the one inside CineFile.html.
   Title, link, date, topics, a picture's address and the first words: nothing more is kept. */
import { readFileSync, writeFileSync } from 'node:fs'; import { pathToFileURL } from 'node:url';
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', eacute: 'é', egrave: 'è', uuml: 'ü', ouml: 'ö', auml: 'ä', pound: '£', euro: '€' };
const decode = s => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => { if (e[0] !== '#') return NAMED[e] ?? m; const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; });
const raw = s => { const c = s.trim(); return /<!\[CDATA\[/.test(c) ? c.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1') : decode(c); }, words = s => decode(decode(s.replace(/<(script|style|figure)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' '))).replace(/\s+/g, ' ').trim();
export function readRss(xml) {
  return [...xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/gi)].slice(0, 20).map(([, , x]) => {
    const all = t => [...x.matchAll(new RegExp('<' + t + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + t + '>', 'gi'))].map(m => raw(m[1])), one = t => all(t)[0] || '';
    const link = (one('link') || decode(x.match(/<link\b[^>]*href="([^"]+)"/i)?.[1] || '')).trim(), text = one('description') || one('summary'), full = one('content:encoded') || one('content'), date = Date.parse(one('pubDate') || one('published') || one('updated') || one('dc:date')) || 0;
    const pics = [x.match(/<media:(?:content|thumbnail)\b[^>]*url="([^"]+)"/i)?.[1], x.match(/<enclosure\b(?=[^>]*type="image)[^>]*url="([^"]+)"/i)?.[1], (text + full).match(/<img[^>]+src=["']([^"']+)/i)?.[1]].map(p => decode(p || '')).filter(p => /^https:\/\/[^ ]+$/.test(p) && !/gravatar|pixel|emoji|\.mp4/i.test(p)), say = words(text);
    return { title: words(one('title')), link, date, cats: all('category').map(words).slice(0, 8).join(', '), ...(pics[0] ? { pic: pics[0] } : {}), say: say.length > 150 ? say.slice(0, 150).replace(/ \S*$/, '') + '…' : say };
  }).filter(i => i.title && /^https?:\/\//i.test(i.link));
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [from, old] = process.argv.slice(2), html = readFileSync('app/CineFile.html', 'utf8'), block = html.match(/const FEEDS = \[([\s\S]*?)\n\];/)[1], urls = [...block.matchAll(/url: '(https:[^']+)'/g)].map(m => m[1]), feeds = {};
  const before = old ? await fetch(old, { signal: AbortSignal.timeout(20000) }).then(r => r.json()).catch(() => null) : null;
  await Promise.all(urls.map(async u => {
    for (let n = 0; n < 2; n++) try { const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; CineFile newsletter; +' + (from || 'https://github.com') + ')', accept: 'application/rss+xml, application/xml, text/xml, */*' }, signal: AbortSignal.timeout(25000) }); if (!r.ok) throw new Error('HTTP ' + r.status); const l = readRss(await r.text()); if (!l.length) throw new Error('empty'); feeds[u] = l; console.log('ok  ', l.length, u); return; } catch (e) { if (n) { console.log('MISS', e.message, u); if (before?.feeds?.[u]) feeds[u] = before.feeds[u]; } else await new Promise(q => setTimeout(q, 3000)); }
  }));
  writeFileSync('site/news.json', JSON.stringify({ at: Date.now(), feeds })); console.log(Object.keys(feeds).length + ' of ' + urls.length + ' sources');
}
