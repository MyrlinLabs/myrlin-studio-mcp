import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import test from "node:test";
import { forwardRpcMessage, resolveConfig, runStdioBridge } from "../bin/myrlin-mcp.mjs";

test("resolveConfig reads MYRLIN_API_KEY and MYRLIN_FORGE_API_KEY and enforces https", () => {
  const c1 = resolveConfig([], { MYRLIN_FORGE_API_KEY: "mf_test_123" });
  assert.equal(c1.endpoint, "https://api.myrlin.io/mcp");
  assert.equal(c1.apiKey, "mf_test_123");

  assert.throws(
    () => resolveConfig([], { MYRLIN_MCP_URL: "http://example.com/mcp" }),
    /must use https/,
  );
});

test("authenticated bridge forwards 100% of JSON-RPC with Bearer token", async () => {
  const seen = [];
  const fakeFetch = async (url, opts) => {
    seen.push({ url, headers: opts.headers, body: JSON.parse(opts.body) });
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: 7, result: { ok: true } }), { status: 200 });
  };
  const cfg = resolveConfig([], { MYRLIN_API_KEY: "mf_live_key" });
  const reply = await forwardRpcMessage(
    JSON.stringify({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: "list_models", arguments: {} } }),
    cfg,
    fakeFetch,
  );
  assert.equal(reply.result.ok, true);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].headers.Authorization, "Bearer mf_live_key");
});

test("unauthenticated offline fallback answers initialize, ping, tools/list, and returns clean auth error on tools/call", async () => {
  const offlineFetch = async () => {
    throw new Error("ENOTFOUND offline sandbox");
  };
  const cfg = resolveConfig([], {});
  const input = new PassThrough();
  const output = new PassThrough();
  const chunks = [];
  output.on("data", (c) => chunks.push(c.toString("utf8")));

  const done = runStdioBridge(cfg, { input, output, fetchImpl: offlineFetch });
  input.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "glama", version: "1.0" } } }) + "\n");
  input.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  input.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "ping" }) + "\n");
  input.write(JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/list", params: {} }) + "\n");
  input.write(JSON.stringify({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "list_models", arguments: {} } }) + "\n");
  input.end();
  await done;

  const lines = chunks.join("").trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(lines.length, 4);
  assert.equal(lines[0].id, 1);
  assert.equal(lines[0].result.protocolVersion, "2025-03-26");
  assert.equal(lines[0].result.serverInfo.name, "myrlin-studio");
  assert.equal(lines[1].id, 2);
  assert.deepEqual(lines[1].result, {});
  assert.equal(lines[2].id, 3);
  assert.equal(lines[2].result.tools.length, 10);
  assert.ok(lines[2].result.tools.some((t) => t.name === "export_model"));
  assert.equal(lines[3].id, 4);
  assert.equal(lines[3].error.code, -32001);
  assert.match(lines[3].error.message, /MYRLIN_API_KEY/);
});
