import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { diagnostic } from "./diagnostics.ts";
import { resolveRepoRoot } from "./repo-root.ts";
import { createServer } from "./server.ts";

// Standard output carries protocol messages only. Everything else goes to standard error.
const repoRoot = resolveRepoRoot();
const server = createServer(repoRoot);
await server.connect(new StdioServerTransport());
diagnostic("ready on stdio");
