import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { resolveRepoRoot } from "../repo-root.ts";
import { createServer } from "../server.ts";
import type { ToolDefinition } from "../tool-types.ts";

export interface TestHarness {
  client: Client;
  /** Calls a tool through the real request path and returns the raw result. */
  call: (name: string, args?: Record<string, unknown>) => ReturnType<Client["callTool"]>;
  close: () => Promise<void>;
}

/**
 * Connects an SDK client to a server over the in-memory linked transport pair, so tests
 * exercise serialisation, validation and dispatch exactly as a real client would.
 */
export async function connectHarness(
  tools: readonly ToolDefinition[] = [],
  repoRoot: string = resolveRepoRoot(),
): Promise<TestHarness> {
  const server = createServer(repoRoot, tools);
  const client = new Client({ name: "outage-lab-test", version: "0.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return {
    client,
    call: (name, args = {}) => client.callTool({ name, arguments: args }),
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}
