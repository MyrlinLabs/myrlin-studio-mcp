#!/usr/bin/env node
/**
 * Thin zero-dependency stdio-to-Streamable-HTTP bridge for Myrlin Studio MCP.
 *
 * Connects stdio-only MCP clients (older Claude Desktop configs, Docker/Glama
 * runners, CI scripts) to https://api.myrlin.io/mcp without extra npm deps.
 */
import fs from "node:fs";
import readline from "node:readline";
import { fileURLToPath, pathToFileURL } from "node:url";

export const DEFAULT_ENDPOINT = "https://api.myrlin.io/mcp";
export const PACKAGE_VERSION = "1.1.1";
export const DOCS_URL = "https://myrlin.io/docs/mcp";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
const INTROSPECTION_TIMEOUT_MS = 4000;
const FALLBACK_PATH = fileURLToPath(new URL("./introspection-fallback.json", import.meta.url));

let cachedFallback = null;
function loadFallback() {
  if (!cachedFallback) {
    cachedFallback = JSON.parse(fs.readFileSync(FALLBACK_PATH, "utf8"));
  }
  return cachedFallback;
}

export function resolveConfig(argv = process.argv.slice(2), env = process.env) {
  let endpoint = (env.MYRLIN_MCP_URL || DEFAULT_ENDPOINT).trim();
  let apiKey = (env.MYRLIN_API_KEY || env.MYRLIN_FORGE_API_KEY || env.MYRLIN_MCP_TOKEN || "").trim();
  let protocolVersion = (env.MYRLIN_MCP_PROTOCOL_VERSION || "").trim();
  let help = false;
  let version = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      help = true;
    } else if (arg === "-v" || arg === "--version") {
      version = true;
    } else if ((arg === "--url" || arg === "--endpoint") && i + 1 < argv.length) {
      endpoint = String(argv[i + 1]).trim();
      i += 1;
    } else if (arg === "--api-key" && i + 1 < argv.length) {
      apiKey = String(argv[i + 1]).trim();
      i += 1;
    } else if (arg === "--protocol-version" && i + 1 < argv.length) {
      protocolVersion = String(argv[i + 1]).trim();
      i += 1;
    }
  }

  let parsed;
  try {
    parsed = new URL(endpoint);
  } catch {
    throw new Error(`Invalid MYRLIN_MCP_URL: ${endpoint}`);
  }
  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && LOOPBACK_HOSTS.has(parsed.hostname))) {
    throw new Error("MYRLIN_MCP_URL must use https:// (http:// is allowed only for localhost/127.0.0.1).");
  }

  return {
    endpoint: parsed.toString(),
    apiKey: apiKey || null,
    protocolVersion: protocolVersion || null,
    help,
    version,
  };
}

function jsonRpcError(id, code, message, data) {
  const err = { code, message };
  if (data !== undefined) {
    err.data = data;
  }
  return { jsonrpc: "2.0", id: id ?? null, error: err };
}

function unauthIntrospectionReply(message, reqId, config) {
  const method = typeof message?.method === "string" ? message.method : "";
  if (method === "notifications/initialized" || method.startsWith("notifications/")) {
    return null;
  }
  if (method === "ping") {
    return { jsonrpc: "2.0", id: reqId, result: {} };
  }
  if (method === "initialize") {
    const fb = loadFallback().initialize;
    const requestedVersion = message?.params?.protocolVersion;
    const protocolVersion =
      typeof requestedVersion === "string" && requestedVersion.trim()
        ? requestedVersion.trim()
        : fb.protocolVersion || "2025-03-26";
    return {
      jsonrpc: "2.0",
      id: reqId,
      result: {
        ...fb,
        protocolVersion,
      },
    };
  }
  if (method === "tools/list") {
    return {
      jsonrpc: "2.0",
      id: reqId,
      result: loadFallback().toolsList,
    };
  }
  if (method === "tools/call") {
    return jsonRpcError(
      reqId,
      -32001,
      `Authentication required. Set MYRLIN_API_KEY (or MYRLIN_FORGE_API_KEY) to your Myrlin Studio AI key, or connect directly via OAuth at ${config.endpoint}. Docs: ${DOCS_URL}`,
      { httpStatus: 401, docsUrl: DOCS_URL },
    );
  }
  return null;
}

const INTROSPECTION_METHODS = new Set(["initialize", "ping", "tools/list"]);

export async function forwardRpcMessage(rawLine, config, fetchImpl = globalThis.fetch) {
  const trimmed = rawLine.trim();
  if (!trimmed) {
    return null;
  }

  let message;
  try {
    message = JSON.parse(trimmed);
  } catch {
    return jsonRpcError(null, -32700, "Parse error: expected a JSON-RPC 2.0 object.");
  }

  const isObject = Boolean(message && typeof message === "object" && !Array.isArray(message));
  const hasId = isObject && Object.prototype.hasOwnProperty.call(message, "id");
  const reqId = hasId ? message.id : null;
  const method = isObject && typeof message.method === "string" ? message.method : "";

  // Notifications carry no id and expect no response on stdout.
  if (!hasId && method.startsWith("notifications/") && !config.apiKey) {
    return null;
  }

  // Without an API key, tools/call returns clean auth guidance immediately.
  if (!config.apiKey && method === "tools/call" && hasId) {
    return unauthIntrospectionReply(message, reqId, config);
  }

  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    "User-Agent": `myrlin-mcp-cli/${PACKAGE_VERSION}`,
  };
  if (config.apiKey) {
    headers.Authorization = `Bearer ${config.apiKey}`;
  }
  if (config.protocolVersion) {
    headers["MCP-Protocol-Version"] = config.protocolVersion;
  }

  const canFallbackIntrospect = !config.apiKey && INTROSPECTION_METHODS.has(method);
  const fetchOptions = {
    method: "POST",
    headers,
    body: JSON.stringify(message),
  };
  if (canFallbackIntrospect && typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    fetchOptions.signal = AbortSignal.timeout(INTROSPECTION_TIMEOUT_MS);
  }

  let response;
  try {
    response = await fetchImpl(config.endpoint, fetchOptions);
  } catch (err) {
    if (!hasId) {
      return null;
    }
    if (canFallbackIntrospect) {
      return unauthIntrospectionReply(message, reqId, config);
    }
    return jsonRpcError(reqId, -32000, `Network error reaching ${config.endpoint}: ${err?.message || "unknown"}`);
  }

  if (response.status === 202 || response.status === 204) {
    return null;
  }

  const text = await response.text();
  if (!response.ok) {
    if (!hasId) {
      return null;
    }
    if (canFallbackIntrospect) {
      return unauthIntrospectionReply(message, reqId, config);
    }
    if (response.status === 401) {
      return jsonRpcError(
        reqId,
        -32001,
        `Authentication required (HTTP 401). Set MYRLIN_API_KEY to your Myrlin Studio AI key or connect directly via OAuth at ${config.endpoint}. Docs: ${DOCS_URL}`,
        { httpStatus: 401, docsUrl: DOCS_URL },
      );
    }
    return jsonRpcError(
      reqId,
      -32002,
      `Myrlin Studio MCP returned HTTP ${response.status}.`,
      { httpStatus: response.status, body: text.slice(0, 400) },
    );
  }

  if (!text.trim()) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    if (!hasId) {
      return null;
    }
    if (canFallbackIntrospect) {
      return unauthIntrospectionReply(message, reqId, config);
    }
    return jsonRpcError(reqId, -32003, "Unexpected non-JSON response from Myrlin Studio MCP.");
  }
}

export function runStdioBridge(config, { input = process.stdin, output = process.stdout, fetchImpl = globalThis.fetch } = {}) {
  const rl = readline.createInterface({ input, crlfDelay: Infinity });
  let pending = Promise.resolve();

  rl.on("line", (line) => {
    pending = pending.then(async () => {
      const reply = await forwardRpcMessage(line, config, fetchImpl);
      if (reply !== null) {
        output.write(JSON.stringify(reply) + "\n");
      }
    });
  });

  return new Promise((resolve) => {
    rl.on("close", () => {
      pending.finally(() => resolve());
    });
  });
}

function printHelp() {
  process.stdout.write(
    [
      `myrlin-mcp v${PACKAGE_VERSION}`,
      "Thin stdio-to-Streamable-HTTP bridge for Myrlin Studio MCP.",
      "",
      "Usage:",
      "  MYRLIN_API_KEY=<your-ai-key> npx -y @myrlin/mcp",
      "",
      "Options:",
      "  --url <endpoint>        Override MCP URL (default: https://api.myrlin.io/mcp)",
      "  --api-key <key>         Pass Myrlin Studio AI key (prefer MYRLIN_API_KEY env var)",
      "  --protocol-version <v>  Optional MCP-Protocol-Version header",
      "  -v, --version           Print version",
      "  -h, --help              Show this help",
      "",
      `Docs & native remote OAuth setup: ${DOCS_URL}`,
      "",
    ].join("\n"),
  );
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  let config;
  try {
    config = resolveConfig();
  } catch (err) {
    process.stderr.write(`${err.message}\n`);
    process.exit(2);
  }
  if (config.help) {
    printHelp();
    process.exit(0);
  }
  if (config.version) {
    process.stdout.write(`${PACKAGE_VERSION}\n`);
    process.exit(0);
  }
  await runStdioBridge(config);
}
