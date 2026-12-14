# Myrlin Studio MCP (`io.myrlin/studio`)

[![Glama MCP Score](https://glama.ai/mcp/connectors/io.myrlin/studio/badges/score.svg)](https://glama.ai/mcp/connectors/io.myrlin/studio)
[![Official MCP Registry](https://img.shields.io/badge/MCP%20Registry-io.myrlin%2Fstudio%20v1.1.0-0ea5e9)](https://registry.modelcontextprotocol.io/v0/servers?search=myrlin)
[![Transport](https://img.shields.io/badge/Transport-Streamable%20HTTP-22c55e)](https://forge.myrlin.io/docs/mcp)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

Official hosted remote **Model Context Protocol (MCP)** server for **[Myrlin Studio](https://forge.myrlin.io)**, powered by **Myrlin Core 2.8**. Build, edit, animate, add particle effects, and export production 3D models for **Minecraft** (`.bbmodel`, Java, Bedrock `.mcaddon`, ModelEngine, MythicMobs, ItemsAdder, Oraxen), **Hytale** (`.blockymodel`, `.blockyanim`, drop-in packs), **game engines** (`GLB`, `FBX`, `OBJ`, `USDZ`), and **3D printing** (`STL`, `3MF`) directly from Claude, Cursor, Windsurf, VS Code, ChatGPT, and Codex.

> **Repository Scope:** This public repository holds the official client configuration (`.mcp.json`, `.cursor-plugin/plugin.json`), Official MCP Registry manifest (`server.json`), and integration documentation for the hosted remote endpoint `https://api.myrlin.io/mcp`. No local install or server hosting is required.

## Live Endpoint & Verification

- **Remote Endpoint (Streamable HTTP):** `https://api.myrlin.io/mcp`
- **Official Documentation:** [forge.myrlin.io/docs/mcp](https://forge.myrlin.io/docs/mcp)
- **Official MCP Registry:** `io.myrlin/studio` (`v1.1.0`, [registry JSON](https://registry.modelcontextprotocol.io/v0/servers?search=myrlin))
- **Glama Verified Connector:** [glama.ai/mcp/connectors/io.myrlin/studio](https://glama.ai/mcp/connectors/io.myrlin/studio) (inspect all 10 tools and test online with MCP Inspector)
- **Authentication:** Public unauthenticated `initialize` and `tools/list`; tool execution supports **OAuth 2.1 Dynamic Client Registration (PKCE)** (`https://api.myrlin.io/.well-known/oauth-authorization-server`) or a **Bearer API Key** (`https://forge.myrlin.io/settings?section=api-keys`).
- **Spend Safety:** Quote-first workflow (`quote` -> `confirm_spend`) always confirms exact credit cost with the user before starting a paid build.

---

## Quick Setup

### Cursor

Add to `~/.cursor/mcp.json` or `.cursor/mcp.json` in your workspace (OAuth 2.1 sign-in starts automatically on first use):

```json
{
  "mcpServers": {
    "myrlin-studio": {
      "type": "http",
      "url": "https://api.myrlin.io/mcp"
    }
  }
}
```

### Claude.ai & Claude Desktop

1. Open **Settings -> Connectors -> Add custom connector** (or **Claude Desktop -> Settings -> Connectors**).
2. Enter the remote MCP URL: `https://api.myrlin.io/mcp`
3. Sign in with your Myrlin Studio account via OAuth 2.1.

### Claude Code

```bash
claude mcp add --transport http myrlin-studio https://api.myrlin.io/mcp
```

### VS Code (GitHub Copilot MCP)

Add to `.vscode/mcp.json`:

```json
{
  "servers": {
    "myrlin-studio": {
      "type": "http",
      "url": "https://api.myrlin.io/mcp"
    }
  }
}
```

### Windsurf

Add to `~/.codeium/windsurf/mcp_config.json`:

```json
{
  "mcpServers": {
    "myrlin-studio": {
      "serverUrl": "https://api.myrlin.io/mcp"
    }
  }
}
```

### Codex CLI

```bash
codex mcp add myrlin-studio --url https://api.myrlin.io/mcp
```

### ChatGPT (Developer Mode)

1. Go to **Settings -> Connectors -> Advanced** and enable **Developer mode**.
2. Click **Add custom connector** and enter `https://api.myrlin.io/mcp`.

### Optional: Bearer API Key Auth

For headless agents or CI pipelines where interactive OAuth is not available, create a personal API key at [forge.myrlin.io/settings?section=api-keys](https://forge.myrlin.io/settings?section=api-keys) and pass it via HTTP header:

```json
{
  "mcpServers": {
    "myrlin-studio": {
      "type": "http",
      "url": "https://api.myrlin.io/mcp",
      "headers": {
        "Authorization": "Bearer ${MYRLIN_API_KEY}"
      }
    }
  }
}
```

---

## Live MCP Tools (10)

| Tool | Mode | Description |
|---|---|---|
| `quote` | Read-only (free) | Check exact credit price before starting a new 3D model, edit, animation clip, or particle effect. |
| `confirm_spend` | Action (confirmed) | Start a previously quoted build after explicit user approval; returns `job_id` and install code. |
| `build_status` | Read-only | Poll queued, building, delivered, or failed job status with optional wait window. |
| `list_models` | Read-only | List or search your saved Myrlin Studio 3D models for Minecraft, Hytale, and 3D printing. |
| `get_model` | Read-only | Inspect model versions, animation clips, particle effects, and signed file links. |
| `export_formats` | Read-only | List available 3D printing and game-engine export formats for a saved model version. |
| `export_model` | Action | Export a saved model version to `stl`, `3mf`, `obj`, `usdz`, `fbx`, or `glb`. |
| `install` | Read-only | Package 1 to 20 models into a Hytale drop-in pack or Minecraft pack with a 7-day install code (`forge.myrlin.io/get/CODE`). |
| `check_credits` | Read-only | Check credit balance, action prices, daily caps, and remaining builds today. |
| `get_guide` | Read-only | Built-in technical guides for Minecraft namespaces/packs, Hytale packs, Blockbench opening, and prompting. |

### Built-In MCP Prompts (4)

- `make_and_install`: End-to-end quote, build, monitor, and install-pack workflow.
- `use_in_hytale_mod`: Step-by-step Hytale `.blockymodel` / `.blockyanim` drop-in pack integration.
- `use_in_minecraft_mod`: Minecraft Bedrock `.mcaddon`, ModelEngine 4, MythicMobs, ItemsAdder, and Oraxen packaging.
- `make_matching`: Build visually cohesive matching asset sets sharing palette and silhouette style.

---

## Links & Companion Starter Packs

- **Myrlin Studio App:** [forge.myrlin.io](https://forge.myrlin.io)
- **MCP Integration Docs:** [forge.myrlin.io/docs/mcp](https://forge.myrlin.io/docs/mcp)
- **REST API Docs:** [forge.myrlin.io/docs/api](https://forge.myrlin.io/docs/api)
- **3D Model Generator:** [forge.myrlin.io/3d-model-generator](https://forge.myrlin.io/3d-model-generator)
- **3D Printing Exports (`STL` / `3MF`):** [forge.myrlin.io/3d-printing](https://forge.myrlin.io/3d-printing)
- **Minecraft Starter Packs (`.bbmodel`, `.mcaddon`, ModelEngine):** [MyrlinLabs/myrlin-minecraft-starter-packs](https://github.com/MyrlinLabs/myrlin-minecraft-starter-packs)
- **Hytale Starter Packs (`.blockymodel`, `.blockyanim`):** [MyrlinLabs/myrlin-hytale-starter-packs](https://github.com/MyrlinLabs/myrlin-hytale-starter-packs)
- **Support:** `support@myrlin.io`
