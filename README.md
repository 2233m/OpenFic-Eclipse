# OpenFic Eclipse

![GitHub Repo stars](https://img.shields.io/github/stars/syrizelink/OpenFic)
![AtomGit Repo stars](https://atomgit.com/Syrize/OpenFic/star/badge.svg)
![License](https://img.shields.io/badge/License-Apache_2.0-red)
![GitHub Release](https://img.shields.io/github/v/release/syrizelink/OpenFic?logo=githubactions&logoColor=white&color=yellow)
![Release Downloads](https://img.shields.io/github/downloads/syrizelink/OpenFic/total?logo=github&logoColor=white&label=Release%20downloads&color=yellow)
![PyPI - Version](https://img.shields.io/pypi/v/openfic?logo=pypi&logoColor=white&color=green)

> 星标、发行版本、下载量和 PyPI 徽章对应上游 OpenFic，不代表 Eclipse 的发布状态。
[![交流群](https://img.shields.io/badge/交流群-1105304435-12B7F5?logo=qq&logoColor=white)](https://qun.qq.com/universal-share/share?ac=1&authKey=XxKBo33K1IAy%2FejDsGPWOn51pCNk1Bu1%2F2dtldtWCWSdPGor4tZkaboxgrGkz2BS&busi_data=eyJncm91cENvZGUiOiIxMTA1MzA0NDM1IiwidG9rZW4iOiJCY1NuV2s5d1B2QmI2R0ZiMldMbDE4MVRPV1puMFJlWjZIRlZrRjk4WGUwY2wvdUlaWEFPZ1cvV0lLbWl6d3JwIiwidWluIjoiMjUzMjEyNDQwNCJ9&data=B2VDUuvIYSScsKPwMeFB6txn6fj8I18zG6EKsmsrZDwPpmNCoJ7r5NTLtmUUf58MK3Lw9evkkPg28EglHJNONA&svctype=4&tempid=h5_group_info)

![OpenFic Banner](./banner.svg)

中文 | [English](./README_EN.md)

> **非官方修改版说明（OpenFic Eclipse）** 本仓库是基于 [syrizelink/OpenFic](https://github.com/syrizelink/OpenFic) 的非官方修改版本，由 2233m 于 2026 年修改维护，与原项目作者不存在隶属或官方背书关系。原项目采用 [Apache License 2.0](./LICENSE) 许可，修改文件清单与说明见 [MODIFICATIONS.md](./MODIFICATIONS.md)。

**OpenFic** 是一款专为小说创作打造的跨平台、用户友好、AI Native 的一站式 Vibe Writing 工具，构建设定、设计角色、定制工作流，让Agent适应你的写作流程，而非反之。

![Demo Screenshot](./demo.png)


## 赞助商

[![Infistar Banner](docs/sponsors/infistar.png)](https://www.infistar.cc/register?aff=WRDQ4VSF&ref_source=link)

**OpenFic × Infistar.cc 无限星河｜高可用全模型 API**

感谢 [Infistar.cc 无限星河](https://www.infistar.cc/register?aff=WRDQ4VSF&ref_source=link) 赞助本项目

- ⚡ **企业级稳定模型服务**：低至官方渠道 0.1 折起，价格公开透明，多节点冗余保障，有效降低长篇写作时的限流与超时中断
- 🔀 **一键接入主流模型**：原生兼容 OpenFic，一个 API Key 即可调用 ChatGPT、Claude、Gemini、Kimi、GLM、DeepSeek 等主流模型，快速为各角色 Agent 配置合适的模型
- 📚 **助力内容检索**：支持 Embedding、Rerank 模型，满足各类超长上下文场景的高速索引与查询需求

🎁 **OpenFic 用户专属福利**：即刻通过 [专属推广链接](https://www.infistar.cc/register?aff=WRDQ4VSF&ref_source=link) 注册立领 $5 体验额度以及首充专属优惠，快速体验便捷高效的 API 服务！


## 何时使用

> [!Tip]  
> *OpenFic 的设计理念是让 Agent 深度参与小说创作过程，而不是替你一键生成没有灵魂的文字，它首先是用户友好的小说写作工具，其次才是面向写作的 AI Agent 系统。*

#### 它适合这些场景：

- 正在写中长篇小说，需要长期维护世界观、角色、伏笔和章节信息
- 希望 Agent 协助你发散思路、检查前后文、补全细节
- 提供完整的设定、文风和剧情走向，希望 Agent 帮助你将灵感转化为文字
- 你有自己的写作流程，希望按需求自定义 Prompt、Agent 和工作流
- 看重本地数据保存、上下文管理和可持续的创作协作

#### 它不适合这些场景：

- 输入一句提示词，然后自动得到一整本小说，这是不切实际的
- 主要需要短篇文案、社媒内容或一次性的通用文本生成
- 你不打算维护复杂的设定信息，也不需要长期上下文和写作流程管理


## 特性

- 🚀**源码自托管**：通过本仓库的 Dockerfile 构建，桌面安装包的可用性以 Eclipse 发布页为准
- 🌙**Eclipse 新增功能**：SillyTavern 聊天补全预设、项目世界书、日月控制台与上下文自检，详见[酒馆预设使用指南](./docs/tavern-presets.md)
- ✒️**专为写作打造**：面向小说写作优化和设计的编辑器，提供便捷、舒适的码字体验
- 🤝**全面的模型支持**：无缝集成来自多种提供商的模型，或是任何兼容 OpenAI API 的模型
- 📱**响应式UI**：专为多平台适配设计的界面，在桌面端、移动端和浏览器上享受无缝体验
- 🧩**定制化工作流**：高度可配置的 Agent 系统，自由的修改任何 Prompt，构建属于你的工作流
- 🤖**人机协同创作**：与 Agent 深度集成的辅助创作，发散思维、构建情节、协同编辑，而非抽卡式的一键生成
- 💾**本地持久化**：所有项目数据均保存在本地，零云存储依赖，确保隐私数据安全
- 🧠**语义化检索**：基于向量的 Agentic RAG，让 Agent 能够在百万字级别的项目中高效检索过往信息
- ⚖️**成本优先**：多层上下文管理，智能压缩、动态截断、稳定缓存，尽可能降低使用成本


## 快速开始

> [!IMPORTANT]
> 本仓库是非官方修改版 OpenFic Eclipse。上游的 Docker 镜像 `ghcr.io/syrizelink/openfic:latest`、PyPI 包 `openfic` 和上游桌面安装包均不包含本仓库的新增功能；本仓库的 `docker-compose.yml` 也仍指向上游镜像。

### 🐳 Eclipse：从源码构建 Docker 镜像

需要 Git 和支持 BuildKit 的 Docker（如 Docker Desktop）。以下是基于本仓库 [Dockerfile](./Dockerfile) 的源码构建示例，尚未验证所有系统和架构的构建结果。

```bash
git clone https://github.com/2233m/OpenFic-Eclipse.git
cd OpenFic-Eclipse
docker build -t openfic-eclipse:local .
docker run -d --name openfic-eclipse -p 127.0.0.1:8000:8000 -v openfic-eclipse:/data openfic-eclipse:local
```

启动后打开 <http://localhost:8000>。此示例仅将服务绑定到本机，并使用独立数据卷 `openfic-eclipse`，避免直接修改上游 OpenFic 的数据。若已有项目需要迁移，请先备份，再单独验证兼容性。

### 🖥 Eclipse：桌面应用

查看 [Eclipse Releases](https://github.com/2233m/OpenFic-Eclipse/releases)。没有安装包时，请不要将上游发布版视为 Eclipse。

本仓库提供 [macOS Apple 芯片（arm64）打包配置](./desktop/electron-builder.eclipse.yml)，需要预先构建前端并准备内置 Python 运行环境。该配置未设置签名身份或自动更新发布源，不代表已有经过签名、公证或验证的安装包。暂不承诺其他平台的 Eclipse 桌面安装包。

### 📖 Eclipse：开始使用新增功能

启动 Eclipse 后，可在 **设置 → 酒馆预设** 导入 SillyTavern 的聊天补全预设，在项目世界书页面管理条目。日月控制台的「上下文自检」可以在不调用模型的情况下预览组装结果。详细步骤、支持范围及[示例 JSON](./docs/tavern-example.json) 见[酒馆预设使用指南](./docs/tavern-presets.md)。

### 上游 OpenFic

如果只需要原版，请参阅 [上游 OpenFic 安装说明](https://github.com/syrizelink/OpenFic#readme)。其中的 Docker、pip 和桌面安装方式不会安装 Eclipse。

## 贡献

欢迎提交任何形式的贡献！如果你有想法、建议或代码改进，欢迎提交 Issue 或 Pull Request。

- **报告 Bug**：如果你发现了任何问题，请在 Issues 中描述详细情况
- **提出功能需求**：有更好的功能想法？在 Issues 中分享你的需求
- **提交代码**：Fork 本仓库，修改代码后提交 Pull Request

## Star History

<a href="https://www.star-history.com/?repos=syrizelink%2FOpenFic&type=date&legend=top-left">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=syrizelink/OpenFic&type=date&theme=dark&legend=top-left&sealed_token=JHQpP1A05gPA9RleC2GLLnXJ5mg_nQHq_VosoaeQPU2yPGneRUJNEyxaEy--2atezknlCUb5HxLE0HB31gJAOr1ezJZHYW92VUSlWh0Ej0bkt4Q3AWVUHQ" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=syrizelink/OpenFic&type=date&legend=top-left&sealed_token=JHQpP1A05gPA9RleC2GLLnXJ5mg_nQHq_VosoaeQPU2yPGneRUJNEyxaEy--2atezknlCUb5HxLE0HB31gJAOr1ezJZHYW92VUSlWh0Ej0bkt4Q3AWVUHQ" />
   <img alt="Star History Chart" src="https://api.star-history.com/chart?repos=syrizelink/OpenFic&type=date&legend=top-left&sealed_token=JHQpP1A05gPA9RleC2GLLnXJ5mg_nQHq_VosoaeQPU2yPGneRUJNEyxaEy--2atezknlCUb5HxLE0HB31gJAOr1ezJZHYW92VUSlWh0Ej0bkt4Q3AWVUHQ" />
 </picture>
</a>

## Repobeats

![Repobeats](https://repobeats.axiom.co/api/embed/a3b67d74bb71044ef2385d65bc469090ee3e0fe6.svg "Repobeats analytics image")

## 致谢

- [SillyTavern](https://github.com/SillyTavern/SillyTavern) - 灵感来源
- [oh-story-claudecode](https://github.com/worldwonderer/oh-story-claudecode) - 内置写作Skill参考

## 社区

[LINUX DO](https://linux.do/)

交流群：[1105304435](https://qun.qq.com/universal-share/share?ac=1&authKey=XxKBo33K1IAy%2FejDsGPWOn51pCNk1Bu1%2F2dtldtWCWSdPGor4tZkaboxgrGkz2BS&busi_data=eyJncm91cENvZGUiOiIxMTA1MzA0NDM1IiwidG9rZW4iOiJCY1NuV2s5d1B2QmI2R0ZiMldMbDE4MVRPV1puMFJlWjZIRlZrRjk4WGUwY2wvdUlaWEFPZ1cvV0lLbWl6d3JwIiwidWluIjoiMjUzMjEyNDQwNCJ9&data=B2VDUuvIYSScsKPwMeFB6txn6fj8I18zG6EKsmsrZDwPpmNCoJ7r5NTLtmUUf58MK3Lw9evkkPg28EglHJNONA&svctype=4&tempid=h5_group_info)


## 许可证

[Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0)
