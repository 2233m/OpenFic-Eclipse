# 修改说明 / Modifications

本文件依据 Apache License 2.0 第 4(b) 条，对相对上游原项目所做的修改进行显著说明。
This document provides prominent notice of changes made relative to the upstream project in accordance with Section 4(b) of the Apache License 2.0.

- **上游项目 (Upstream)** [syrizelink/OpenFic](https://github.com/syrizelink/OpenFic)
- **上游基准提交 (Upstream base commit)** `4236069512a8f219004172fe4af94b44ca6b8bec`
- **修改年份与维护者 (Modified by)** 2233m, 2026
- **许可证 (License)** Apache License 2.0（原项目代码继续遵循原许可，本仓库包含完整 `LICENSE`）
- **独立性说明** 本项目为非官方修改版，不代表 OpenFic 原作者立场或官方发布。

## 主要功能与工程改动 (Summary of Changes)

1. **酒馆预设兼容与预设库 (SillyTavern preset compatibility)**：支持导入、解析、保存和导出酒馆 Chat Completion 预设，管理激活预设，应用提示词条目、宏、深度注入与采样参数；新增 `/api/v1/tavern-presets` 系列接口。
2. **日月版上下文与状态回放 (Eclipse context and state)**：新增 `eclipse.py`、`eclipse_state.py` 以及日月控制台、独立陪聊与上下文自检等功能。
3. **世界书与条目规则 (World books and entry rules)**：新增世界书模型、服务、迁移 `1033_add_tavern_presets.py` 与 `1034_world_books.py`，扩展世界信息条目触发规则与前端世界书管理界面。
4. **前端界面与控制台**：新增酒馆预设设置页、日月聊天/控制台/状态编辑组件及相关中英文文案（JSON 语言文件不支持行内注释，统一在此登记）。
5. **桌面端自包含打包与修复 (Self-contained macOS packaging)**：新增 `desktop/electron-builder.eclipse.yml` 与 `desktop/src/main/runtime/bundled.ts`，支持打包内置 Python 后端与前端资源的 macOS arm64 DMG，并修复了打包后因应用名称判断失效而错误回退到外部旧运行环境的问题（已通过回归测试验证）。Eclipse 打包配置不包含自动更新发布源。
6. **构建与忽略规则**：`.gitignore` 增加 `.DS_Store`，`backend/pyproject.toml` 与 `backend/uv.lock` 更新了相应依赖/打包配置（生成锁文件不添加行内注释）。

## 相对上游修改的文件清单 (Modified Files Relative to Upstream)

### 修改的已有文件 (Modified existing files)

- `.gitignore`
- `README.md`
- `README_EN.md`
- `backend/app/agent_runtime/graph/orchestrator/graph.py`
- `backend/app/agent_runtime/graph/react_agent.py`
- `backend/app/agent_runtime/persistence/loader.py`
- `backend/app/agent_runtime/persistence/persister.py`
- `backend/app/agent_runtime/revisions.py`
- `backend/app/agent_runtime/runner/event_translator.py`
- `backend/app/agent_runtime/runner/subagent_runner.py`
- `backend/app/agent_runtime/types.py`
- `backend/app/api/routers/world_info_entries.py`
- `backend/app/api/schemas/world_info.py`
- `backend/app/main.py`
- `backend/app/plugins/services.py`
- `backend/app/storage/models/__init__.py`
- `backend/app/storage/models/revision_world_entry_snapshot.py`
- `backend/app/storage/models/world_info_entry.py`
- `backend/app/storage/repos/world_info_entry_repo.py`
- `backend/app/storage/services/world_info_entry_service.py`
- `backend/pyproject.toml`
- `backend/tests/agent_runtime/test_orchestrator_graph.py`
- `backend/tests/conftest.py`
- `backend/tests/storage/test_database_migration.py`
- `backend/uv.lock`
- `desktop/src/main/config.ts`
- `desktop/src/main/main.ts`
- `desktop/src/main/runtime/openfic.ts`
- `desktop/src/main/runtime/setup-runner.ts`
- `frontend/src/features/assistant/components/agent/agent-messages.tsx`
- `frontend/src/features/assistant/components/agent/message-blocks/messages/special/agent-output-message.tsx`
- `frontend/src/features/assistant/components/agent/message-blocks/messages/user/user-request-message.tsx`
- `frontend/src/features/assistant/components/assistant-sidebar.tsx`
- `frontend/src/features/settings/components/settings-content.tsx`
- `frontend/src/features/settings/lib/settings-categories.tsx`
- `frontend/src/features/settings/lib/settings-route.ts`
- `frontend/src/features/world-info/components/entry-list-item.tsx`
- `frontend/src/features/world-info/components/entry-list.tsx`
- `frontend/src/features/world-info/components/import-world-info-dialog.tsx`
- `frontend/src/features/world-info/pages/world-info-page.tsx`
- `frontend/src/i18n/locales/en.json`
- `frontend/src/i18n/locales/zh-CN.json`
- `frontend/src/lib/api-client.ts`
- `frontend/src/lib/theme.ts`
- `frontend/src/lib/world-info.types.ts`

### 新增的文件 (Added files)

- `backend/app/agent_runtime/context/eclipse.py`
- `backend/app/agent_runtime/context/eclipse_state.py`
- `backend/app/agent_runtime/context/tavern.py`
- `backend/app/agent_runtime/context/tavern_chat.py`
- `backend/app/agent_runtime/context/tavern_regex.py`
- `backend/app/agent_runtime/context/tavern_turn.py`
- `backend/app/api/routers/tavern_presets.py`
- `backend/app/storage/migrations/versions/1033_add_tavern_presets.py`
- `backend/app/storage/migrations/versions/1034_world_books.py`
- `backend/app/storage/models/tavern_preset.py`
- `backend/app/storage/models/world_book.py`
- `backend/app/storage/services/eclipse_reading.py`
- `backend/app/storage/services/tavern_presets.py`
- `backend/app/storage/services/world_books.py`
- `backend/tests/api/test_eclipse_compat.py`
- `backend/tests/api/test_tavern_chats.py`
- `backend/tests/api/test_tavern_presets.py`
- `backend/tests/api/test_world_books.py`
- `desktop/electron-builder.eclipse.yml`
- `desktop/src/main/runtime/bundled.ts`
- `desktop/tests/main/bundled.test.mjs`
- `docs/tavern-example.json`
- `docs/tavern-presets.md`
- `frontend/src/features/assistant/components/agent/tavern-choices.ts`
- `frontend/src/features/assistant/components/agent/tavern-display.tsx`
- `frontend/src/features/assistant/components/agent/tavern-display.worker.ts`
- `frontend/src/features/assistant/components/tavern-chat-context.ts`
- `frontend/src/features/assistant/components/tavern-chat.tsx`
- `frontend/src/features/assistant/components/tavern-console.tsx`
- `frontend/src/features/settings/components/eclipse-controls.tsx`
- `frontend/src/features/settings/components/tavern-presets-settings.css`
- `frontend/src/features/settings/components/tavern-presets-settings.tsx`
- `frontend/src/features/settings/lib/tavern-preset.test.ts`
- `frontend/src/features/settings/lib/tavern-preset.ts`
- `frontend/src/features/world-info/components/world-book-controls.tsx`

> 注：代码文件（`.py`、`.ts`、`.tsx`、`.mjs`）均已在文件头部加入修改声明；JSON、`uv.lock` 等不支持或不宜写入注释的文件集中在本文件中声明。
