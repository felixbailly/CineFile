const { app, BrowserWindow, protocol, ipcMain, shell, session, net, Menu, safeStorage } = require('electron'), path = require('node:path'), fs = require('node:fs'), { versions } = require('./versions'), { google } = require('./google'), { clips } = require('./clips');
const HOME = require('./home.json').home, PAGE = 'cinefile://app/';
protocol.registerSchemesAsPrivileged([{ scheme: 'cinefile', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
if (!app.requestSingleInstanceLock()) app.quit(); // two windows would write over each other
let V = null; const mine = e => { const f = e.senderFrame; return !!f && f.url.startsWith(PAGE) && f === e.sender.mainFrame; }, web = u => /^(https?|mailto|tel|webcal):/i.test(u);
app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
app.on('window-all-closed', () => app.quit());
const look = () => ({ minWidth: 420, minHeight: 500, title: 'CineFile', backgroundColor: '#fbfaf6', autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, plugins: true, additionalArguments: ['--shell=' + app.getVersion()] } });
const isPage = u => u.startsWith(PAGE), pages = () => BrowserWindow.getAllWindows().filter(w => isPage(w.webContents.getURL()));
/* The same rules for every window, also the ones opened from CineFile itself */
app.on('web-contents-created', (_, wc) => {
  wc.setWindowOpenHandler(({ url }) => { if (isPage(url) && isPage(wc.getURL())) return { action: 'allow', overrideBrowserWindowOptions: look(), outlivesOpener: true }; if (url.startsWith('blob:' + PAGE.slice(0, -1))) return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, width: 1100, height: 860, webPreferences: { preload: undefined, plugins: true } } }; if (web(url)) shell.openExternal(url); return { action: 'deny' }; });
  wc.on('will-navigate', (e, url) => { if (isPage(url)) return; e.preventDefault(); if (web(url)) shell.openExternal(url); });
});
function open() {
  const win = new BrowserWindow({ ...look(), width: 1440, height: 900, show: false });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.loadURL(PAGE);
}
app.whenReady().then(() => {
  V = versions({ dir: path.join(app.getPath('userData'), 'versions'), bundled: path.join(__dirname, 'CineFile.html'), home: HOME, shell: app.getVersion(), fetch: (u, o) => net.fetch(u, o) });
  protocol.handle('cinefile', q => new URL(q.url).pathname === '/' ? new Response(V.open(), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } }) : new Response('', { status: 404 }));
  const s = session.defaultSession, OK = new Set(['fileSystem', 'clipboard-read', 'clipboard-sanitized-write', 'fullscreen', 'persistent-storage']);
  s.setPermissionRequestHandler((wc, what, yes, d) => yes(OK.has(what) && (d.requestingUrl || wc.getURL()).startsWith(PAGE) || what === 'fullscreen')); s.setPermissionCheckHandler((wc, what, from) => OK.has(what) && String(from).startsWith('cinefile:'));
  s.webRequest.onBeforeSendHeaders({ urls: ['https://www.youtube.com/embed/*', 'https://www.youtube-nocookie.com/embed/*'] }, (d, yes) => yes({ requestHeaders: { ...d.requestHeaders, Referer: HOME } })); // YouTube only plays when it knows where from
  const safe = safeStorage.isEncryptionAvailable(), own = require('./home.json'), G = google({ file: path.join(app.getPath('userData'), 'google.bin'), id: safe && own.googleId || '', secret: own.googleSecret || '', open: u => shell.openExternal(u), lock: t => safeStorage.encryptString(t), unlock: b => safeStorage.decryptString(b), fetch: (u, o) => net.fetch(u, o) });
  for (const k of ['status', 'connect', 'disconnect', 'call', 'setup']) ipcMain.handle('google:' + k, (e, ...a) => { if (!mine(e)) throw new Error('no'); return G[k](...a); });
  let last = null; app.on('browser-window-focus', (_, w) => { last = w; }); const waiting = []; clips({ give: t => { const l = pages(), w = l.includes(last) ? last : l[0]; if (w && heard.has(w.webContents.id)) w.webContents.send('clip', t); else waiting.push(t); return true; } }); const heard = new Set(); // pictures from the browser extension
  ipcMain.on('clips', e => { if (!mine(e)) return; heard.add(e.sender.id); e.sender.once('destroyed', () => heard.delete(e.sender.id)); for (const t of waiting.splice(0)) e.sender.send('clip', t); });
  ipcMain.on('ready', e => { if (mine(e)) V.ready(); });
  ipcMain.handle('update', async e => { if (!mine(e)) throw new Error('no'); if (await V.update()) setImmediate(() => pages().forEach(w => w.loadURL(PAGE))); });
  ipcMain.handle('print', async e => { if (!mine(e)) throw new Error('no'); const b = await e.sender.printToPDF({ printBackground: true, preferCSSPageSize: true }), dir = path.join(app.getPath('temp'), 'CineFile'); fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, 'CineFile ' + Date.now() + '.pdf'); fs.writeFileSync(f, b); const bad = await shell.openPath(f); if (bad) shell.showItemInFolder(f); });
  Menu.setApplicationMenu(Menu.buildFromTemplate([...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []), { label: 'Window', submenu: [{ label: 'New Window', accelerator: 'CmdOrCtrl+N', click: () => { const w = BrowserWindow.getFocusedWindow(); if (w && isPage(w.webContents.getURL())) w.webContents.executeJavaScript('newWindow()', true).catch(console.warn); } }, { role: 'minimize' }, { role: 'close' }] }, { role: 'editMenu' }, { label: 'View', submenu: [{ role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' }, { role: 'togglefullscreen' }] }])); open();
});
