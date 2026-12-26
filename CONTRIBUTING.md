# 贡献指南 · Contributing Guide

[中文](#中文) · [English](#english)

---

<a id="中文"></a>

## 中文

感谢你考虑为面试副驾 InCopilot 做出贡献！🎉

### 可以贡献什么

- 🐛 报告 Bug（请使用 Issue 模板，附复现步骤、系统版本、应用版本）
- 💡 提出新功能建议（先开 Issue 讨论，再动手写代码）
- 🔧 提交代码修复或功能 PR
- 📝 改进文档、翻译（目前界面为中文，欢迎协助 i18n）
- 🖥️ **特别欢迎**：Windows 版系统音频捕获方案（当前原生组件仅支持 macOS）

### 开发环境

```bash
git clone https://github.com/heaton35/InCopilot.git
cd InCopilot
npm install
npm run build:native   # 仅 macOS
npm start
```

- Node.js 18+；macOS 原生组件编译需 Xcode 命令行工具（`xcode-select --install`）
- 修改主进程/预加载后需重启应用；渲染层 `renderer.html` 为单文件结构，改动后重启即可生效

### 提交规范

- Commit message 使用约定式提交：`feat:` / `fix:` / `docs:` / `refactor:` / `chore:`（中英文皆可）
- 一个 PR 只做一件事，保持改动聚焦
- PR 描述中说明：解决了什么问题、如何验证、是否有行为变更

### 安全红线（务必遵守）

- **绝不提交任何 API Key、Token、手机号等敏感信息**
- 不引入遥测/统计上报类依赖
- 保持「数据不出本机」的隐私红线：面试资料只存本地
- 涉及系统音频的改动必须维持「只读旁路」原则：不改系统输出、不建虚拟设备、不发声

### 行为准则

参与本项目即表示同意遵守 [行为准则](CODE_OF_CONDUCT.md)。

---

<a id="english"></a>

## English

Thanks for considering a contribution to InCopilot! 🎉

### What You Can Contribute

- 🐛 Bug reports (use the Issue template with repro steps, OS & app version)
- 💡 Feature ideas (open an Issue for discussion before coding)
- 🔧 Code fixes and features via PRs
- 📝 Docs and translations (the UI is currently Chinese-only — i18n help is very welcome)
- 🖥️ **Especially welcome**: a Windows system-audio capture implementation (the native helper currently supports macOS only)

### Development Setup

```bash
git clone https://github.com/heaton35/InCopilot.git
cd InCopilot
npm install
npm run build:native   # macOS only (requires Xcode Command Line Tools)
npm start
```

### Commit & PR Conventions

- Use Conventional Commits: `feat:` / `fix:` / `docs:` / `refactor:` / `chore:`
- One PR, one concern — keep changes focused
- In the PR description, state: what problem it solves, how you verified it, and any behavior changes

### Security Ground Rules

- **Never commit API keys, tokens, phone numbers, or any sensitive data**
- No telemetry/analytics dependencies
- Preserve the privacy red line: interview data stays on the local machine
- Audio capture must remain read-only: never modify system output, create virtual devices, or emit sound

By participating, you agree to our [Code of Conduct](CODE_OF_CONDUCT.md).
