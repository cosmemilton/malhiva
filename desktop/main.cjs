const { app, BrowserWindow, Menu, dialog, ipcMain, net, protocol, shell } = require('electron');
const { randomUUID, createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { replaceFile } = require('./project-files.cjs');

const scheme = 'malhiva';
const home = scheme + '://editor/index.html';
const renderer = path.join(__dirname, '..', 'dist-desktop');
const projectLimit = 5 * 1024 * 1024;
const exportLimit = 64 * 1024 * 1024;
const projectExtensions = new Set(['.malhiva', '.infracanvas']);
const allowedExternal = new Set(['hub.docker.com', 'mcr.microsoft.com']);
const extensions = new Set(['zip', 'yaml', 'yml', 'txt', 'md', 'sh', 'ps1', 'json', 'conf', 'ini', 'env', 'example']);
protocol.registerSchemesAsPrivileged([{ scheme, privileges: {
  standard: true, secure: true, supportFetchAPI: true, corsEnabled: true,
} }]);

let window;
const projectFiles = new Map();
let dialogOpen = false;

function verifySender(event) {
  if (!window || event.sender !== window.webContents ||
      event.senderFrame !== window.webContents.mainFrame || event.senderFrame.url !== home) {
    throw new Error('Origem não autorizada.');
  }
}

function suggestedName(value, fallback) {
  if (typeof value !== 'string') return fallback;
  const safe = value.replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').trim().replace(/[. ]+$/g, '');
  return safe || fallback;
}

function remember(file) {
  const id = randomUUID();
  if (projectFiles.size >= 24) projectFiles.delete(projectFiles.keys().next().value);
  projectFiles.set(id, file);
  return { id, name: path.basename(file) };
}

async function withDialog(callback) {
  if (dialogOpen) return null;
  dialogOpen = true;
  try {
    return await callback();
  } finally {
    dialogOpen = false;
  }
}

function registerFiles() {
  ipcMain.handle('malhiva:project:open', (event) => {
    verifySender(event);
    return withDialog(async () => {
      const result = await dialog.showOpenDialog(window, {
        title: 'Abrir projeto Malhiva', properties: ['openFile'],
        filters: [{ name: 'Projetos Malhiva e InfraCanvas', extensions: ['malhiva', 'infracanvas'] }],
      });
      if (result.canceled || !result.filePaths[0]) return null;
      const file = result.filePaths[0];
      if (!projectExtensions.has(path.extname(file).toLowerCase())) throw new Error('Formato de projeto inválido.');
      const handle = await fs.open(file, 'r');
      try {
        const info = await handle.stat();
        if (!info.isFile()) throw new Error('Selecione um arquivo de projeto.');
        if (info.size > projectLimit) throw new Error('O arquivo de projeto excede o limite de 5 MB.');
        const bytes = Buffer.alloc(info.size + 1);
        const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0);
        if (bytesRead > info.size) throw new Error('O arquivo mudou durante a leitura. Abra-o novamente.');
        return { ...remember(file), content: bytes.subarray(0, bytesRead).toString('utf8') };
      } finally { await handle.close(); }
    });
  });
  ipcMain.handle('malhiva:project:save', (event, { id, name, content } = {}) => {
    verifySender(event);
    if (typeof content !== 'string' || Buffer.byteLength(content, 'utf8') > projectLimit) {
      throw new Error('O projeto excede o limite de 5 MB para arquivo.');
    }
    return withDialog(async () => {
      if (typeof id === 'string' && projectFiles.has(id)) {
        const file = projectFiles.get(id);
        await replaceFile(file, content);
        return { id, name: path.basename(file) };
      }
      const result = await dialog.showSaveDialog(window, {
        title: 'Salvar projeto Malhiva', defaultPath: suggestedName(name, 'projeto.malhiva'),
        filters: [{ name: 'Projeto Malhiva', extensions: ['malhiva'] }],
      });
      if (result.canceled || !result.filePath) return null;
      const file = /\.malhiva$/i.test(result.filePath) ? result.filePath : result.filePath + '.malhiva';
      if (file !== result.filePath) {
        const exists = await fs.lstat(file).then(() => true, (error) => {
          if (error.code !== 'ENOENT') throw error;
          return false;
        });
        if (exists) {
          const confirm = await dialog.showMessageBox(window, {
            type: 'question', title: 'Substituir projeto?',
            message: 'Já existe um projeto chamado ' + path.basename(file) + '.',
            buttons: ['Cancelar', 'Substituir'], cancelId: 0, defaultId: 0,
          });
          if (confirm.response !== 1) return null;
        }
      }
      await replaceFile(file, content);
      return remember(file);
    });
  });
  ipcMain.handle('malhiva:export:save', (event, { name, data } = {}) => {
    verifySender(event);
    if (!(data instanceof ArrayBuffer) || data.byteLength > exportLimit) throw new Error('Exportação inválida ou acima de 64 MB.');
    const filename = suggestedName(name, 'exportacao');
    const ext = path.extname(filename).slice(1).toLowerCase();
    return withDialog(async () => {
      const result = await dialog.showSaveDialog(window, {
        title: 'Salvar exportação', defaultPath: filename,
        filters: extensions.has(ext) ? [{ name: 'Arquivo gerado (' + ext.toUpperCase() + ')', extensions: [ext] }] : [],
      });
      if (result.canceled || !result.filePath) return false;
      await replaceFile(result.filePath, Buffer.from(data));
      return true;
    });
  });
}

async function serveRenderer(request) {
  const u = new URL(request.url);
  if (u.hostname !== 'editor' || request.method !== 'GET') return new Response(null, { status: 404 });
  const localPath = path.resolve(renderer, '.' + decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname));
  const localRelative = path.relative(renderer, localPath);
  if (!localRelative || localRelative.startsWith('..') || path.isAbsolute(localRelative)) {
    return new Response(null, { status: 404 });
  }
  const resource = await net.fetch(pathToFileURL(localPath).toString()).catch(() => null);
  if (!resource) return new Response(null, { status: 404 });
  if (localRelative !== 'index.html') return resource;
  const html = await resource.text();
  // The hashed inline script is the initial theme selection. No wildcard or unsafe inline scripts.
  const bootstrap = html.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? '';
  const themeHash = createHash('sha256').update(bootstrap).digest('base64');
  return new Response(html, { headers: {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': "default-src 'none'; script-src 'self' 'sha256-" + themeHash + "'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'",
  } });
}

function openExternal(url) {
  const address = new URL(url);
  if (address.protocol === 'https:' && allowedExternal.has(address.hostname)) {
    void shell.openExternal(address.href);
  }
}

function createWindow() {
  window = new BrowserWindow({
    width: 1460, height: 940, minWidth: 720, minHeight: 520, title: 'Malhiva',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'), sandbox: true,
      nodeIntegration: false, contextIsolation: true, webSecurity: true, webviewTag: false,
    },
  });
  window.webContents.setWindowOpenHandler(({ url }) => { openExternal(url); return { action: 'deny' }; });
  window.webContents.on('will-navigate', (event, url) => {
    if (url === home) return;
    event.preventDefault();
    openExternal(url);
  });
  window.webContents.on('will-attach-webview', (event) => event.preventDefault());
  window.webContents.session.setPermissionRequestHandler((contents, permission, cb, details) => {
    cb(contents === window?.webContents && details.isMainFrame &&
      details.requestingUrl === home && permission === 'clipboard-sanitized-write');
  });
  window.webContents.session.setPermissionCheckHandler((contents, permission, origin, details) =>
    contents === window?.webContents && details.isMainFrame &&
    origin === scheme + '://editor/' && permission === 'clipboard-sanitized-write');
  window.on('closed', () => { window = undefined; projectFiles.clear(); });
  void window.loadURL(home);
}

app.whenReady().then(() => {
  protocol.handle(scheme, serveRenderer);
  Menu.setApplicationMenu(null);
  registerFiles();
  createWindow();
  app.on('activate', () => { if (!window) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
