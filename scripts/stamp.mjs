/* Puts the address of new versions into CineFile.html and makes what gets published.
   node scripts/stamp.mjs https://name.github.io/cinefile/ [address of the installers]  ->  site/ */
import { readFileSync, writeFileSync, mkdirSync, cpSync } from 'node:fs'; import { createHash } from 'node:crypto';
const [home, get = ''] = process.argv.slice(2); if (!/^https:\/\/[^\s'"<>\\]+\/$/.test(home || '')) throw new Error('Give the address, starting with https:// and ending with /');
let s = readFileSync('app/CineFile.html', 'utf8'); const one = (re, what) => { const m = s.match(re); if (!m) throw new Error('app/CineFile.html has no ' + what + '. Is it the right file?'); return m[1]; };
const version = one(/const APP_V = '(\d+\.\d+\.\d+)'/, 'version'), needs = one(/APP_NEEDS = '(\d+\.\d+\.\d+)'/, 'needed app version'), news = JSON.parse('[' + one(/APP_NEWS = \[(.*?)\], HOME_AT/, 'news').replace(/'((?:[^'\\]|\\.)*)'/g, (_, t) => JSON.stringify(t.replace(/\\'/g, "'"))) + ']');
one(/HOME_AT = (''\/\*HOME\*\/)/, 'place for the address'); s = s.replace("HOME_AT = ''/*HOME*/", () => "HOME_AT = '" + home + "'/*HOME*/");
mkdirSync('site', { recursive: true }); cpSync('web', 'site', { recursive: true });
writeFileSync('site/CineFile.html', s);
writeFileSync('site/index.html', s.replace('<title>CineFile</title>', () => '<title>CineFile</title>\n<link rel="manifest" href="manifest.webmanifest">\n<link rel="apple-touch-icon" href="icon-180.png">\n<meta name="apple-mobile-web-app-title" content="CineFile">'));
writeFileSync('site/version.json', JSON.stringify({ version, needs, news, size: Buffer.byteLength(s), sha256: createHash('sha256').update(s).digest('hex'), get }, null, 2));
console.log('CineFile ' + version + ' for ' + home);
