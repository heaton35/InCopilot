<div align="center">

<img src="docs/images/logo.png" width="96" alt="InCopilot Logo"/>

# 面试副驾 InCopilot

**AI 实时面试辅助桌面应用 · 你的随身面试智囊**

**AI-powered real-time interview copilot for your desktop**

[![Website](https://img.shields.io/badge/官网-simplewaycreative.com-7c3aed)](https://www.simplewaycreative.com)
[![Author](https://img.shields.io/badge/Author-黄杰%20%40heaton35-blue)](https://github.com/heaton35)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-macOS%2014.2%2B%20%7C%20Windows-lightgrey)](#)
[![Electron](https://img.shields.io/badge/Electron-35-47848F?logo=electron)](#)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

[English](#english) · [中文](#中文)

</div>

---

<a id="中文"></a>

## 🇨🇳 中文说明

### 这是什么？

面试副驾（InCopilot）是一款开源的 AI 面试辅助桌面应用（Electron 原生应用）。它以「只读旁路」方式捕获线上面试中面试官的语音提问，实时转写并生成结构化回答建议，同时提供面试前的深度调研、专属问答库生成、AI 模拟面试训练等完整备战能力。

**核心特性**

- 🎙️ **系统音频只读抓题** — 基于 macOS 14.2+ Core Audio Process Tap 技术，只读捕获会议声音：不修改系统默认输出、不创建虚拟音频设备、不占用会议语音通道、永不发声
- 🤖 **实时回答建议** — 面试官提问自动转写后，生成「定性 / 核心 / 三点 / 话术 / 避坑」结构化答案
- 📚 **专属问答库** — 上传简历 + 岗位 JD + 公司资料，AI 深度调研并生成定制化预制问答
- 🏋️ **AI 模拟面试** — AI 扮演面试官逐题追问并点评，附面试准备清单与倒计时节奏
- 🔒 **隐私红线** — 面试资料全部保存在本机，只有 LLM 请求与 ASR 音频片段发往你自己配置的接口
- 🔌 **免代理内置服务** — 内置本地转发服务（127.0.0.1:8787），LLM / ASR 接口即填即用，无跨域困扰

### 系统要求

| 平台 | 要求 |
| --- | --- |
| macOS | 14.2 及以上（系统音频捕获依赖 Core Audio Process Tap） |
| Windows | Windows 10/11（语音抓题使用麦克风/声卡立体声混音方案） |

需要自行准备：
- 兼容 OpenAI `/chat/completions` 的大模型接口（如 DeepSeek、智谱 GLM、通义等）及 API Key
- 兼容 `/audio/transcriptions` 的语音转写接口（如硅基流动 SenseVoiceSmall）及 API Key

### 安装（普通用户）

1. 前往 [Releases](../../releases) 下载最新安装包：
   - macOS：`面试副驾-x.y.z.dmg`（或 `-mac.zip`）
   - Windows：`面试副驾 Setup x.y.z.exe`
2. **macOS 首次打开**：当前版本为 ad-hoc 签名，Gatekeeper 可能提示"无法打开"。请在访达中 **右键 App → 打开 → 打开**，或在「系统设置 → 隐私与安全性」点"仍要打开"（只需一次）。
3. 首次使用系统音频抓题时，按引导在「系统设置 → 隐私与安全性 → 屏幕录制」中为「面试副驾」开启一次性授权（仅只读旁听，不录画面）。

详细图文使用说明见 [docs/usage.zh-CN.md](docs/usage.zh-CN.md)。

### 从源码运行（开发者）

```bash
# 1. 克隆仓库
git clone https://github.com/heaton35/InCopilot.git
cd InCopilot

# 2. 安装依赖
npm install

# 3. 编译 macOS 原生音频组件（仅 macOS 需要，需安装 Xcode 命令行工具）
npm run build:native

# 4. 启动开发模式
npm start

# 5. 打包分发
npm run dist:mac   # macOS (dmg + zip)
npm run dist:win   # Windows (nsis)
```

### 项目结构

```
InCopilot/
├── main.js                  # Electron 主进程（内置本地服务 / 窗口 / 原生音频桥接）
├── preload.js               # 预加载桥（contextBridge 安全暴露原生能力）
├── renderer.html            # 渲染层界面与业务逻辑（单文件）
├── native-src/
│   └── audio-helper.m       # macOS 原生音频捕获源码（Objective-C, Core Audio Tap）
├── scripts/
│   └── build-native.sh      # 原生组件编译脚本
├── build/                   # 应用图标（icns / ico）
└── docs/                    # 使用说明等文档
```

### 数据与隐私边界

- 所有面试资料、问答库仅保存在本机（localStorage），不上传
- 账号信息（手机号/称呼，选填邮箱）仅在注册后经 HTTPS 加密传输，密码加密校验、不存明文；可随时在「设置 → 账号与隐私」申请删除
- 系统音频全程只读，不外放、不录音落盘、不占用语音通道
- 语音片段仅发往**你自己配置**的 ASR 接口；问答内容仅发往**你自己配置**的 LLM 接口

### 合规与免责

本工具旨在帮助求职者**准备与练习**面试。请在遵守面试方规则与法律法规的前提下使用，使用者需自行承担使用后果。详见应用内《用户协议与免责声明》。

### 参与贡献

欢迎 Issue、PR 与建议！请先阅读 [贡献指南 CONTRIBUTING.md](CONTRIBUTING.md) 与 [行为准则](CODE_OF_CONDUCT.md)。安全问题请按 [SECURITY.md](SECURITY.md) 私下报告。

## 👨‍💻 关于作者 · About Me

**黄杰（[@heaton35](https://github.com/heaton35)）** · 独立 AI 应用开发者 · SIMPLEWAY 曦微主理人

> 从实业到 AI：做人机共治的实用派 AI 应用开发者

- 🏭 **背景**：从传统行业一线跨界进入 AI 应用开发，专注把真实业务场景打磨成普通人随手可用的 AI 工具，主张「人机共治、真实可用」
- 🛠️ **技能**：Electron / Node.js 桌面应用、macOS 原生开发（Core Audio）、React 前端工程化、LLM/ASR 集成、零依赖可自托管架构、AI 内容工业化
- 🚀 **代表项目**：
  - [面试副驾 InCopilot](https://github.com/heaton35/InCopilot) — AI 实时面试辅助桌面应用（macOS 系统音频只读捕获 + LLM 实时答题）
  - 物流运营分析系统 — 纯前端 React SPA 的物流运营测算与可视化分析工具（ECharts + 方案库管理），Cloudflare Pages 一键部署
  - AI 漫剧《加班》与虚拟人 IP — 一次孵化、多端变现的内容工业化实践

### 🌐 访问我的官网

**👉 [www.simplewaycreative.com](https://www.simplewaycreative.com)** — 更多实用 AI 工具、项目案例与开发手记，都在这里持续更新。如果这个项目对你有帮助，欢迎 Star ⭐ 并到官网逛逛～

### 📮 联系我

- 邮箱：[280147440@qq.com](mailto:280147440@qq.com)
- GitHub：[@heaton35](https://github.com/heaton35)
- 商务合作 / 项目交流：邮件标题注明来意即可，一般 1-2 个工作日内回复

---

© 2026 SIMPLEWAY 曦微 · [陕ICP备19021088号](https://beian.miit.gov.cn/) · 保留所有权利（代码部分按 MIT 许可证授权）

### 许可证

[MIT License](LICENSE) © 2026 SIMPLEWAY 曦微

> 致谢：原生音频捕获方案参考 [insidegui/AudioCap](https://github.com/insidegui/AudioCap)（MIT）。

---

<a id="english"></a>

## 🇬🇧 English

### What is InCopilot?

InCopilot (面试副驾, "Interview Copilot") is an open-source AI interview-assistance desktop app built with Electron. It passively captures the interviewer's voice during online interviews, transcribes questions in real time, and generates structured answer suggestions — plus pre-interview deep research, a customized Q&A bank, and AI mock-interview training.

**Key Features**

- 🎙️ **Read-only system audio capture** — Powered by macOS 14.2+ Core Audio Process Tap: never changes your default output, creates no virtual audio device, occupies no call channel, and never plays sound
- 🤖 **Real-time answer hints** — Transcribed questions are turned into structured answers (verdict / key points / 3-step structure / talk track / pitfalls)
- 📚 **Custom Q&A bank** — Upload your résumé, the job description and company info; AI researches deeply and generates tailored Q&A
- 🏋️ **AI mock interviews** — An AI interviewer asks follow-ups and grades you, with prep checklists and countdown pacing
- 🔒 **Privacy by design** — All interview data stays on your machine; only LLM requests and ASR audio clips go to the endpoints **you** configure
- 🔌 **Built-in local proxy** — A local service (127.0.0.1:8787) forwards LLM/ASR requests, no CORS hassle, no separate proxy process

### Requirements

| Platform | Requirement |
| --- | --- |
| macOS | 14.2+ (system-audio capture relies on Core Audio Process Tap) |
| Windows | 10/11 |

You also need your own API keys:
- An OpenAI-compatible `/chat/completions` LLM endpoint
- A `/audio/transcriptions`-compatible speech-to-text endpoint (e.g. SenseVoiceSmall via SiliconFlow)

### Install (End Users)

1. Download the latest package from [Releases](../../releases) (`.dmg` / `-mac.zip` for macOS, `Setup.exe` for Windows).
2. **macOS first launch**: builds are currently ad-hoc signed, so Gatekeeper may warn. Right-click the app → **Open** → **Open** (once only).
3. On first audio capture, grant the one-time **Screen Recording** permission when guided (read-only listening; no video is recorded).

### Run from Source (Developers)

```bash
git clone https://github.com/heaton35/InCopilot.git
cd InCopilot
npm install
npm run build:native   # macOS only: builds the Core Audio helper (Xcode CLT required)
npm start              # dev mode
npm run dist:mac       # package for macOS
npm run dist:win       # package for Windows
```

### Data & Privacy

- All interview materials and Q&A banks stay on your device
- LLM prompts and ASR audio clips are sent only to the endpoints you configure
- System audio is captured read-only — never played back, never saved to disk

### Disclaimer

This tool is intended to help candidates **prepare and practice**. Use it in compliance with interview policies and applicable laws; you are responsible for how you use it.

### Contributing

Issues and PRs are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md). Report security issues privately per [SECURITY.md](SECURITY.md).

## 👨‍💻 About the Author

**Huang Jie ([@heaton35](https://github.com/heaton35))** · Independent AI App Developer · Founder of SIMPLEWAY

> From industry to AI: building practical, human-AI co-governed applications.

- 🏭 **Background**: Crossed over from traditional industry into AI application development, focused on turning real business scenarios into AI tools anyone can use
- 🛠️ **Skills**: Electron/Node.js desktop apps, macOS native development (Core Audio), React front-end engineering, LLM/ASR integration, zero-dependency self-hostable architecture, AI content industrialization
- 🚀 **Featured Projects**:
  - [InCopilot](https://github.com/heaton35/InCopilot) — AI-powered real-time interview copilot (read-only macOS system audio capture + live LLM answers)
  - Logistics Operations Analysis System — a pure front-end React SPA for logistics cost modeling & visual analytics (ECharts + scenario library), one-click deploy on Cloudflare Pages
  - AI comic-drama "Overtime" & virtual human IPs — industrialized AI content production

### 🌐 Visit My Website

**👉 [www.simplewaycreative.com](https://www.simplewaycreative.com)** — More practical AI tools, project showcases and dev notes. If this project helps you, a Star ⭐ means a lot!

### 📮 Contact

- Email: [280147440@qq.com](mailto:280147440@qq.com)
- GitHub: [@heaton35](https://github.com/heaton35)
- Business inquiries: please state your purpose in the subject line; I usually reply within 1–2 business days

---

© 2026 SIMPLEWAY. All rights reserved (code licensed under MIT).

### License

[MIT](LICENSE) © 2026 SIMPLEWAY 曦微

> Acknowledgement: the native audio capture approach is inspired by [insidegui/AudioCap](https://github.com/insidegui/AudioCap) (MIT).
