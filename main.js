/* 面试副驾 InCopilot · Electron 主进程
 * 职责：
 *  1) 内置本地 HTTP 服务（替代独立 Python 代理）：/chat 转发 LLM，/asr 转发语音转写，/ping 自检
 *  2) 创建应用窗口，加载 renderer.html
 *  3) 桥接原生系统音频捕获（Core Audio Process TAP helper）
 * 红线：应用永不发声、不占用会议语音通道、系统音频只读旁路。
 */
const { app, BrowserWindow, ipcMain, systemPreferences, dialog, shell } = require('electron');
const http = require('http');
const https = require('https');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const PORT = 8787;
let mainWindow = null;
let audioHelper = null;
let audioHelperActive = false;

/* ---------------- 内置本地服务：完全兼容原 Python 代理 ---------------- */
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}
function json(res, status, obj) {
  const body = Buffer.from(JSON.stringify(obj), 'utf8');
  cors(res);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': body.length });
  res.end(body);
}

// 通用 upstream POST：把 buffer 发到目标 URL，带回状态码与响应体
function upstreamPost(url, buffer, headers, timeoutMs = 120000) {
  return new Promise((resolve, reject) => {
    let u;
    try { u = new URL(url); } catch (e) { return reject(new Error('无效的接口地址：' + url)); }
    const lib = u.protocol === 'https:' ? https : http;
    const req = lib.request(u, { method: 'POST', headers }, resp => {
      const parts = [];
      resp.on('data', c => parts.push(c));
      resp.on('end', () => resolve({ status: resp.statusCode, body: Buffer.concat(parts), type: resp.headers['content-type'] || '' }));
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error('上游接口超时')));
    req.on('error', reject);
    if (buffer) req.write(buffer);
    req.end();
  });
}

async function handleChat(req, res) {
  try {
    const raw = await readBody(req);
    const data = JSON.parse(raw.toString('utf8'));
    let base = (data.base || '').replace(/\/$/, '');
    const key = data.key || '';
    let payload = data.payload || {};
    const model = data.model || '';
    if (model && !payload.model) payload.model = model;
    if (base.endsWith('/chat/completions')) base = base.slice(0, -'/chat/completions'.length);
    if (!base || !key) throw new Error('接口地址或 Key 为空');
    const url = base + '/chat/completions';
    const out = await upstreamPost(url, Buffer.from(JSON.stringify(payload), 'utf8'), {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + key,
      'Content-Length': Buffer.byteLength(JSON.stringify(payload))
    });
    cors(res);
    res.writeHead(out.status, { 'Content-Type': out.type || 'application/json; charset=utf-8' });
    res.end(out.body);
  } catch (e) {
    json(res, 400, { error: { message: e.message || String(e) } });
  }
}

// 语音转写转发：multipart/form-data 原样透传（保留 boundary）
async function handleAsr(req, res) {
  try {
    const ct = req.headers['content-type'] || '';
    const boundary = (ct.match(/boundary=(.+)$/) || [])[1];
    if (!boundary) throw new Error('缺少 multipart boundary');
    const base = (req.headers['x-asr-base'] || '').replace(/\/$/, '');
    const key = req.headers['x-asr-key'] || '';
    if (!base || !key) throw new Error('语音接口地址或 Key 为空');
    const buffer = await readBody(req);
    const url = base.replace(/\/audio\/transcriptions$/, '') + '/audio/transcriptions';
    const out = await upstreamPost(url, buffer, {
      'Content-Type': ct,
      'Authorization': 'Bearer ' + key,
      'Content-Length': buffer.length
    });
    cors(res);
    res.writeHead(out.status, { 'Content-Type': out.type || 'application/json; charset=utf-8' });
    res.end(out.body);
  } catch (e) {
    json(res, 400, { error: { message: e.message || String(e) } });
  }
}

function startLocalServer() {
  const server = http.createServer((req, res) => {
    if (req.method === 'OPTIONS') { cors(res); res.writeHead(204); return res.end(); }
    if (req.url && req.url.startsWith('/ping')) return json(res, 200, { ok: true, service: 'incopilot-native', version: app.getVersion() });
    if (req.method === 'POST' && (req.url === '/chat' || req.url.startsWith('/chat?'))) return handleChat(req, res);
    if (req.method === 'POST' && (req.url === '/asr' || req.url.startsWith('/asr?'))) return handleAsr(req, res);
    return json(res, 404, { error: 'not found' });
  });
  server.on('error', err => {
    if (err.code === 'EADDRINUSE') {
      dialog.showErrorBox('端口被占用', `内置服务端口 ${PORT} 被占用。若仍在运行旧的「启动代理.command」，请先关闭它再打开本应用。`);
    }
  });
  server.listen(PORT, '127.0.0.1', () => console.log('[incopilot] local service on http://127.0.0.1:' + PORT));
}

/* ---------------- 窗口 ---------------- */
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280, height: 860, minWidth: 900, minHeight: 620,
    title: '面试副驾 InCopilot',
    backgroundColor: '#ffffff',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });
  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, 'renderer.html'));
  mainWindow.on('closed', () => { mainWindow = null; stopAudioHelper(); });
  // 外部链接用系统浏览器打开
  mainWindow.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}

/* ---------------- 原生音频辅助程序（Core Audio Process TAP） ---------------- */
function helperPath() {
  const name = process.platform === 'win32' ? 'audio-helper.exe' : 'audio-helper';
  // asar 打包后，带 unpack 的二进制位于 app.asar.unpacked
  const candidates = [
    path.join(__dirname, 'native', name),
    path.join(__dirname, '..', 'app.asar.unpacked', 'native', name),
    path.join(process.resourcesPath || '', 'app.asar.unpacked', 'native', name)
  ];
  for (const p of candidates) { try { if (fs.existsSync(p)) return p; } catch (e) {} }
  return candidates[0];
}
// 二进制帧解析状态
let pcmState = { buf: Buffer.alloc(0), rate: 48000, chunks: [], chunkSamples: 0, sampleRate: 48000 };
const PCM_CHUNK_SECONDS = 12; // 每 12 秒打包一段 WAV 送 ASR

// float32(mono) 累积 → 16bit PCM WAV
function flushPcmToWav() {
  if (!pcmState.chunks.length || pcmState.chunkSamples === 0) return;
  const total = pcmState.chunkSamples;
  const wavData = Buffer.alloc(total * 2);
  let off = 0;
  for (const c of pcmState.chunks) {
    const n = Math.min(c.length, total - off / 2);
    for (let i = 0; i < n; i++) {
      let v = c[i]; if (v > 1) v = 1; if (v < -1) v = -1;
      wavData.writeInt16LE(Math.round(v * 32767), off); off += 2;
    }
  }
  const rate = pcmState.sampleRate;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + wavData.length, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22); header.writeUInt32LE(rate, 24); header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
  header.write('data', 36); header.writeUInt32LE(wavData.length, 40);
  const wav = Buffer.concat([header, wavData]);
  if (mainWindow) mainWindow.webContents.send('audio-pcm-wav', wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength));
  pcmState.chunks = []; pcmState.chunkSamples = 0;
}

function feedPcmBuffer(buf) {
  pcmState.buf = Buffer.concat([pcmState.buf, buf]);
  const B = pcmState.buf;
  // 头：8 字节 "SCPTAP01" + 8 字节 [rate][ch]
  if (B.length < 16) return;
  if (!pcmState.headerDone) {
    if (B.slice(0, 8).toString('ascii') !== 'SCPTAP01') { pcmState.buf = Buffer.alloc(0); return; }
    const rate = B.readUInt32LE(8);
    pcmState.sampleRate = rate || 48000;
    pcmState.buf = B.slice(16); pcmState.headerDone = true;
  }
  // 帧：4 字节小端长度 + N 字节 float32
  while (pcmState.buf.length >= 4) {
    const n = pcmState.buf.readUInt32LE(0);
    if (n === 0 || n > 4 * 48000 * 2 || pcmState.buf.length < 4 + n) break;
    const f32 = pcmState.buf.slice(4, 4 + n);
    const samples = n / 4;
    pcmState.chunks.push(Buffer.from(f32));
    pcmState.chunkSamples += samples;
    pcmState.buf = pcmState.buf.slice(4 + n);
    if (pcmState.chunkSamples >= pcmState.sampleRate * PCM_CHUNK_SECONDS) flushPcmToWav();
  }
  // 防止无边界增长
  if (pcmState.buf.length > 4 * 48000 * 2) pcmState.buf = pcmState.buf.slice(-4);
}

function startAudioHelper() {
  return new Promise((resolve, reject) => {
    if (audioHelperActive) return resolve({ ok: true, msg: 'already running' });
    const hp = helperPath();
    if (!fs.existsSync(hp)) return reject(new Error('未找到原生音频组件：' + hp));
    pcmState = { buf: Buffer.alloc(0), chunks: [], chunkSamples: 0, sampleRate: 48000, headerDone: false };
    audioHelper = spawn(hp, [], { stdio: ['ignore', 'pipe', 'pipe'] });
    let settled = false;
    audioHelper.stdout.on('data', d => { feedPcmBuffer(d); }); // 二进制 PCM
    audioHelper.stderr.on('data', d => {
      const s = d.toString().trim();
      if (mainWindow) mainWindow.webContents.send('audio-helper-log', s);
      if (!settled && s.indexOf('READY') >= 0) { settled = true; audioHelperActive = true; resolve({ ok: true }); }
      else if (!settled && /^ERR|error|denied|fail/i.test(s)) { settled = true; reject(new Error(s)); }
    });
    audioHelper.on('exit', code => {
      audioHelperActive = false; audioHelper = null;
      flushPcmToWav();
      if (mainWindow) mainWindow.webContents.send('audio-helper-exit', code);
      if (!settled) { settled = true; reject(new Error('音频组件退出，code=' + code)); }
    });
  });
}
function stopAudioHelper() {
  if (audioHelper) { try { audioHelper.kill('SIGTERM'); } catch (e) {} }
  audioHelper = null; audioHelperActive = false;
}

/* ---------------- IPC ---------------- */
ipcMain.handle('native-start-audio', async () => {
  // 先直接尝试启动：若已授权会立即成功；若未授权 helper 会因权限错误退出。
  try { return await startAudioHelper(); }
  catch (e) {
    const msg = e.message || '';
    // 权限相关错误 → 引导到系统设置（一次性授权，之后静默）
    if (/权限|permission|status=-?\d+|who|proc list|denied/i.test(msg)) {
      if (process.platform === 'darwin') {
        shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture');
        return {
          ok: false, needPermission: true,
          msg: '首次使用需要授权「屏幕录制」权限（系统音频捕获必需，仅只读旁听，不会录画面）。已在系统设置中为你打开该页面，请开启「面试副驾」的开关后回到应用重试。'
        };
      }
    }
    return { ok: false, msg: '启动原生音频失败：' + msg };
  }
});
// 主动查询屏幕录制授权状态，供页面显示引导
ipcMain.handle('native-audio-permission', async () => {
  if (process.platform !== 'darwin') return { granted: true, platform: process.platform };
  const screen = systemPreferences.getMediaAccessStatus('screen');
  return { granted: screen === 'granted', screen, mic: systemPreferences.getMediaAccessStatus('microphone') };
});
ipcMain.handle('native-open-permission', async () => {
  if (process.platform === 'darwin') shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture');
  return { ok: true };
});
ipcMain.handle('native-stop-audio', async () => { stopAudioHelper(); return { ok: true }; });
ipcMain.handle('native-ping', async () => {
  try {
    const r = await upstreamPost('http://127.0.0.1:' + PORT + '/ping', null, {}, 5000);
    return { ok: r.status === 200, status: r.status };
  } catch (e) { return { ok: false, msg: e.message }; }
});
ipcMain.handle('app-version', async () => app.getVersion());

/* ---------------- 生命周期 ---------------- */
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => { if (mainWindow) { if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.focus(); } });
  app.whenReady().then(() => {
    startLocalServer();
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}


/* ---------------- 合规上报 + 账号服务对接（PIPL 合规） ---------------- */
const API_BASE = 'https://www.simplewaycreative.com/api/incopilot';
const AUTH_ACTIONS = { login: 'auth/login', register: 'auth/register', reset: 'auth/reset',
  'reset-question': 'auth/reset-question', logout: 'auth/logout', me: 'auth/me' };
function regPendingPath(){ return path.join(app.getPath('userData'), 'pending_reg.json'); }
function apiPost(urlPath, payload, headers){
  return new Promise((resolve) => {
    try {
      const u = new URL(API_BASE + urlPath);
      const body = Buffer.from(JSON.stringify(Object.assign({ ver: app.getVersion() }, payload || {})), 'utf8');
      const h = Object.assign({ 'Content-Type': 'application/json', 'Content-Length': body.length }, headers || {});
      const req = https.request({ hostname: u.hostname, path: u.pathname, method: 'POST',
        headers: h, timeout: 8000 },
        (res) => { let b = ''; res.on('data', c => b += c); res.on('end', () => { try { resolve(JSON.parse(b)); } catch (e) { resolve(null); } }); });
      req.on('error', () => resolve(null));
      req.on('timeout', () => { req.destroy(); resolve(null); });
      req.write(body); req.end();
    } catch (e) { resolve(null); }
  });
}
/* 协议同意上报（不含个人信息；失败落 pending 待重试） */
async function registerUser(data){
  const payload = JSON.stringify(Object.assign({ ver: app.getVersion() }, data || {}));
  let r = null;
  try { r = await apiPost('/register', data); } catch (e) {}
  if (r && r.ok) {
    try { if (fs.existsSync(regPendingPath())) fs.unlinkSync(regPendingPath()); } catch (e) {}
    return { ok: true, synced: 1 };
  }
  try { fs.writeFileSync(regPendingPath(), payload); } catch (e) {}
  return { ok: false, synced: 0 };
}
ipcMain.handle('register-user', (e, data) => registerUser(data));
/* 账号操作代理（登录/注册/验证码/找回/登出），密码不明文落盘 */
ipcMain.handle('auth-request', (e, action, data) => {
  const urlPath = AUTH_ACTIONS[action];
  if (!urlPath) return Promise.resolve({ ok: false, msg: 'unknown action' });
  return apiPost(urlPath, data || {});
});
ipcMain.handle('app-quit', () => { app.quit(); });
app.on('ready', () => setTimeout(retryPendingReg, 3000));
function retryPendingReg(){
  try {
    const p = regPendingPath();
    if (fs.existsSync(p)) {
      const data = JSON.parse(fs.readFileSync(p, 'utf8'));
      apiPost('/register', data).then(r => { if (r && r.ok) { try { fs.unlinkSync(p); } catch (e) {} } });
    }
  } catch (e) {}
}
