# OpenFic Eclipse

![GitHub Repo stars](https://img.shields.io/github/stars/syrizelink/OpenFic)
![AtomGit Repo stars](https://atomgit.com/Syrize/OpenFic/star/badge.svg)
![License](https://img.shields.io/badge/License-Apache_2.0-red)
![GitHub Release](https://img.shields.io/github/v/release/syrizelink/OpenFic?logo=githubactions&logoColor=white&color=yellow)
![Release Downloads](https://img.shields.io/github/downloads/syrizelink/OpenFic/total?logo=github&logoColor=white&label=Release%20downloads&color=yellow)
![PyPI - Version](https://img.shields.io/pypi/v/openfic?logo=pypi&logoColor=white&color=green)

> Stars, releases, release downloads and the PyPI badge refer to upstream OpenFic, not Eclipse releases.
[![交流群](https://img.shields.io/badge/交流群-1105304435-12B7F5?logo=qq&logoColor=white)](https://qun.qq.com/universal-share/share?ac=1&authKey=XxKBo33K1IAy%2FejDsGPWOn51pCNk1Bu1%2F2dtldtWCWSdPGor4tZkaboxgrGkz2BS&busi_data=eyJncm91cENvZGUiOiIxMTA1MzA0NDM1IiwidG9rZW4iOiJCY1NuV2s5d1B2QmI2R0ZiMldMbDE4MVRPV1puMFJlWjZIRlZrRjk4WGUwY2wvdUlaWEFPZ1cvV0lLbWl6d3JwIiwidWluIjoiMjUzMjEyNDQwNCJ9&data=B2VDUuvIYSScsKPwMeFB6txn6fj8I18zG6EKsmsrZDwPpmNCoJ7r5NTLtmUUf58MK3Lw9evkkPg28EglHJNONA&svctype=4&tempid=h5_group_info)

[中文](./README.md) | English

> **Unofficial Modified Edition (OpenFic Eclipse)** This repository is an unofficial modified version based on [syrizelink/OpenFic](https://github.com/syrizelink/OpenFic), modified and maintained by 2233m in 2026. It is not affiliated with or endorsed by the original OpenFic authors. Licensed under [Apache License 2.0](./LICENSE). See [MODIFICATIONS.md](./MODIFICATIONS.md) for the list of changes.

**OpenFic** is an all-in-one, cross-platform, AI-native writing tool built for fiction authors. It helps you build world, design characters, and shape custom workflows, so the Agent fits your writing process instead of forcing you into its own.

![Demo Screenshot](./demo.png)

## Sponsors

[![Infistar Banner](docs/sponsors/infistar_en.png)](https://www.infistar.cc/register?aff=WRDQ4VSF&ref_source=link)

**OpenFic × Infistar.cc | Highly Available API for All Models**

Thanks to [Infistar.cc](https://www.infistar.cc/register?aff=WRDQ4VSF&ref_source=link) for sponsoring this project.

- ⚡ **Reliable, enterprise-grade model services**: transparent pricing starting at just 1% of official rates, with multi-node redundancy to reduce rate limits and timeout interruptions during long-form writing
- 🔀 **Easy access to leading models**: native compatibility with OpenFic lets you use ChatGPT, Claude, Gemini, Kimi, GLM, DeepSeek, and more with a single API key, so you can quickly choose suitable models for each Agent role
- 📚 **Support for content retrieval**: Embedding and Rerank models enable fast indexing and queries for projects that require very long contexts

🎁 **Exclusive benefits for OpenFic users**: register through our [exclusive referral link](https://www.infistar.cc/register?aff=WRDQ4VSF&ref_source=link) to receive $5 in trial credits and a special offer on your first top-up, and try the API service right away!

## When to Use OpenFic

> [!Tip]  
> *OpenFic is designed for Agent-assisted writing, not one-click novel generation. It is first and foremost a writing tool for fiction, and then an AI Agent system built around that workflow.*

#### It works well when you:

- are writing a mid-length or long-form novel and need to keep track of worldbuilding, characters, foreshadowing, and chapter details
- want an Agent to help with brainstorming, continuity checks, and detail expansion
- already have your own setting, tone, and plot direction, and want help turning ideas into actual prose
- want to customize prompts, Agents, and workflows around your own writing process
- care about local data storage, context management, and sustainable long-term collaboration

#### It is probably not a good fit when you:

- expect to type one prompt and get a complete novel automatically
- mainly need short-form marketing copy, social posts, or generic one-off text generation
- do not plan to maintain detailed project material or long-term writing context

## Features

- 🚀 **Self-host from source**: build using this repository's Dockerfile; see Eclipse Releases for desktop package availability
- 🌙 **Eclipse additions**: SillyTavern chat-completion presets, project world books, the Eclipse console, and context inspection. See the [preset guide (Chinese)](./docs/tavern-presets.md).
- ✒️ **Built for writing**: an editor designed around fiction writing, with a comfortable long-form writing experience
- 🤝 **Broad model support**: works with many providers, including any model compatible with the OpenAI API
- 📱 **Responsive UI**: designed for desktop, mobile, and browser use without breaking the workflow
- 🧩 **Custom workflows**: a highly configurable Agent system that lets you adapt prompts and workflows to your needs
- 🤖 **Human-AI co-writing**: Agents help with brainstorming, plotting, and editing, instead of replacing the writing process with one-click generation
- 💾 **Local persistence**: all project data stays on your machine, with no cloud storage dependency
- 🧠 **Semantic retrieval**: Agentic RAG built on vector search, so Agents can retrieve information efficiently even in projects with millions of words
- ⚖️ **Cost-aware context handling**: layered context management, smart compression, dynamic truncation, and stable caching to reduce usage cost

## Quick Start

> [!IMPORTANT]
> This repository is OpenFic Eclipse, an unofficial modified edition. The upstream Docker image (`ghcr.io/syrizelink/openfic:latest`), PyPI package (`openfic`), and upstream desktop installers do not include this repository's additions. This repository's `docker-compose.yml` also still points to the upstream image.

### 🐳 Eclipse: Build a Docker image from source

Requires Git and Docker with BuildKit support (such as Docker Desktop). This example is based on the repository's [Dockerfile](./Dockerfile); builds have not been verified on every operating system and architecture.

```bash
git clone https://github.com/2233m/OpenFic-Eclipse.git
cd OpenFic-Eclipse
docker build -t openfic-eclipse:local .
docker run -d --name openfic-eclipse -p 127.0.0.1:8000:8000 -v openfic-eclipse:/data openfic-eclipse:local
```

After startup, open <http://localhost:8000>. This example binds the service to the local machine and uses a separate data volume, `openfic-eclipse`, to avoid directly changing upstream OpenFic data. Back up any existing projects and verify compatibility separately before migrating them.

### 🖥 Eclipse: Desktop app

Check [Eclipse Releases](https://github.com/2233m/OpenFic-Eclipse/releases). If no installer is available, do not treat an upstream release as Eclipse.

This repository contains a [macOS Apple Silicon (arm64) packaging configuration](./desktop/electron-builder.eclipse.yml). It requires prebuilt frontend assets and a prepared bundled Python runtime. The configuration specifies neither a signing identity nor an auto-update feed; it does not establish that a signed, notarized, or verified installer is available. Eclipse desktop installers for other platforms are not promised.

### 📖 Eclipse: Try the new features

After starting Eclipse, import SillyTavern chat-completion presets in **Settings → Tavern Presets** and manage entries in each project's world books. The Eclipse console's context inspection previews the assembled context without a model call. See the [preset guide (Chinese)](./docs/tavern-presets.md) for steps and compatibility details, and the [example JSON](./docs/tavern-example.json).

### Upstream OpenFic

If you want the original edition instead, follow the [upstream OpenFic installation instructions](https://github.com/syrizelink/OpenFic#readme). Its Docker, pip, and desktop installation methods do not install Eclipse.

## Contributing

Contributions of any kind are welcome. If you have ideas, suggestions, or code improvements, feel free to open an Issue or submit a Pull Request.

- **Report bugs**: open an Issue with as much detail as possible
- **Suggest features**: share your ideas in Issues
- **Submit code**: fork the repository, make your changes, and open a Pull Request

See [CONTRIBUTING.md](./CONTRIBUTING.md) for detailed contribution guidelines.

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

## Acknowledgements

- [SillyTavern](https://github.com/SillyTavern/SillyTavern) - inspiration
- [oh-story-claudecode](https://github.com/worldwonderer/oh-story-claudecode) - reference for the built-in writing Skill

## Community

[LINUX DO](https://linux.do/)

交流群：[1105304435](https://qun.qq.com/universal-share/share?ac=1&authKey=XxKBo33K1IAy%2FejDsGPWOn51pCNk1Bu1%2F2dtldtWCWSdPGor4tZkaboxgrGkz2BS&busi_data=eyJncm91cENvZGUiOiIxMTA1MzA0NDM1IiwidG9rZW4iOiJCY1NuV2s5d1B2QmI2R0ZiMldMbDE4MVRPV1puMFJlWjZIRlZrRjk4WGUwY2wvdUlaWEFPZ1cvV0lLbWl6d3JwIiwidWluIjoiMjUzMjEyNDQwNCJ9&data=B2VDUuvIYSScsKPwMeFB6txn6fj8I18zG6EKsmsrZDwPpmNCoJ7r5NTLtmUUf58MK3Lw9evkkPg28EglHJNONA&svctype=4&tempid=h5_group_info)

## License

[Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0)
