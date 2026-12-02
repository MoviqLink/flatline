/** Entry point: `node src/main.ts --power-stdin --zone <CC> --deliver <url>`. */
import { runCli } from "./cli.ts";
import { realIO } from "./real-io.ts";

process.exitCode = await runCli(process.argv.slice(2), realIO());
