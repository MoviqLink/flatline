/**
 * Diagnostic text goes to standard error only. Standard output carries protocol messages
 * and nothing else.
 */
export function diagnostic(message: string): void {
  process.stderr.write(`[outage-lab] ${message}\n`);
}
