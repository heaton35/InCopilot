/* 面试副驾 · 预加载桥接：向渲染页暴露只读的原生能力 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('__incopilot', {
  // 运行环境标识
  isNative: true,
  platform: process.platform,
  appVersion: process.env.npm_package_version || '1.0.8',
  // 内置服务端口（页面据此走本地代理，无需手动启动代理）
  localService: 'http://127.0.0.1:8787',
  ping: () => ipcRenderer.invoke('native-ping'),
  version: () => ipcRenderer.invoke('app-version'),
  register: (data) => ipcRenderer.invoke('register-user', data),
  auth: (action, data) => ipcRenderer.invoke('auth-request', action, data),
  quit: () => ipcRenderer.invoke('app-quit'),
  // 原生系统音频
  startAudio: () => ipcRenderer.invoke('native-start-audio'),
  stopAudio: () => ipcRenderer.invoke('native-stop-audio'),
  audioPermission: () => ipcRenderer.invoke('native-audio-permission'),
  openPermission: () => ipcRenderer.invoke('native-open-permission'),
  onAudioLog: (cb) => ipcRenderer.on('audio-helper-log', (_, s) => cb(s)),
  onAudioExit: (cb) => ipcRenderer.on('audio-helper-exit', (_, code) => cb(code)),
  onPcmWav: (cb) => ipcRenderer.on('audio-pcm-wav', (_, buf) => cb(buf))
});
