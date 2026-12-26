# 变更日志 · Changelog

本项目遵循 [语义化版本](https://semver.org/lang/zh-CN/) 与 [Keep a Changelog](https://keepachangelog.com/zh-CN/) 规范。
All notable changes to this project will be documented in this file.

## [1.0.8] - 2026-12-17

### 新增 Added
- 内置本地 HTTP 服务（端口 8787），替代独立 Python 代理，LLM/ASR 转发开箱即用
- macOS 原生系统音频捕获组件（Core Audio Process Tap，macOS 14.2+）：只读旁路、不改系统输出、不建虚拟设备、一次性授权
- 账号体系：手机号注册/登录、安全问题自助找回密码、登录态 30 天免登
- 《用户协议与免责声明》首启确认流程（PIPL 合规，协议同意上报含失败重试）

### 改进 Improved
- 渲染层整合为单文件 `renderer.html`，包含面试管理、深度调研、问答库、模拟面试、实时辅助完整流程
- 打包配置：asarUnpack 原生组件、ad-hoc 签名、mac dmg/zip 与 win nsis 目标

### 开源整理 Open-sourcing
- 修复 `/ping` 接口版本号硬编码（改为读取应用版本）
- 修复 preload 中 `appVersion` 回退值与实际版本不一致（1.0.3 → 1.0.8）
- 移除主进程 PCM 帧解析中的一处无效代码
- 补充 LICENSE（MIT）、README（中英双语）、CONTRIBUTING、CHANGELOG、CODE_OF_CONDUCT、SECURITY、Issue/PR 模板与 .gitignore

## [1.0.1 ~ 1.0.7] - 2026-12

- 早期内部迭代版本：从「浏览器单文件 + Python 代理」方案演进为 Electron 原生应用；未对外发布，细节从略。

[1.0.8]: https://github.com/heaton35/InCopilot/releases/tag/v1.0.8
