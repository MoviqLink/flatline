/** Entry point: `node src/main.ts --api <url>` or `--replay <file> --at <time>`. */
import { realIO, runCli } from "./cli.ts";

process.exitCode = await runCli(process.argv.slice(2), realIO());
