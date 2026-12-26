# 安全政策 · Security Policy

## 支持的版本 · Supported Versions

| 版本 Version | 支持状态 Supported |
| --- | --- |
| 1.0.x（最新 latest） | ✅ |
| < 1.0 | ❌ |

## 报告安全漏洞 · Reporting a Vulnerability

**请不要通过公开 Issue 报告安全问题。**
**Please do NOT report security vulnerabilities via public Issues.**

请通过 GitHub 的 [Private Vulnerability Reporting](../../security/advisories/new) 功能私下提交，或私信联系维护者 [@heaton35](https://github.com/heaton35)。我们会在 72 小时内确认收到，并在修复后公开致谢（征得你同意的前提下）。

Please use GitHub's private vulnerability reporting or contact [@heaton35](https://github.com/heaton35) directly. We aim to acknowledge reports within 72 hours and will credit reporters (with permission) after fixes ship.

## 安全设计要点 · Security Notes

本项目处理音频与大模型接口凭据，贡献者请特别注意：

- 本地服务仅监听 `127.0.0.1`；用户 API Key 由用户自行配置、仅存本机，仓库中**不得**包含任何密钥
- 渲染进程启用 `contextIsolation`、禁用 `nodeIntegration`；通过 `preload.js` 的 contextBridge 最小化暴露原生能力
- 系统音频捕获为只读旁路，不落盘、不外传（仅发往用户自配置的 ASR 接口）
- 账号密码加密校验，不明文存储

The local service binds to `127.0.0.1` only. User API keys are user-supplied, stored locally, and must never be committed. The renderer runs with context isolation and no Node integration; native capabilities are minimally exposed via `contextBridge`. Audio capture is read-only and never persisted.
