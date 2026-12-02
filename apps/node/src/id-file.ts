/**
 * The node id: random, created on first start and kept in a local file.
 * The file holds the id and nothing else. The file is reached through IdFileIO,
 * and the random source is an argument, so tests use fakes.
 */
export interface IdFileIO {
  /** File content, or null when the file is missing or unreadable. */
  read(): string | null;
  write(text: string): void;
}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Reuses a stored id. A missing or damaged file gets a new random id. */
export function loadOrCreateId(
  io: IdFileIO,
  randomId: () => string = () => crypto.randomUUID(),
): string {
  const stored = io.read()?.trim() ?? "";
  if (ID.test(stored)) return stored;
  const id = randomId();
  io.write(`${id}\n`);
  return id;
}
