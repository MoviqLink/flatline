/** The prose of docs/NODE.md. Figures are never typed here: they come from the generated tables. */

export const TITLE = "# Node: a sentinel with no screen";

export function status(): string[] {
  return [
    "## Reference design, not built",
    "",
    "This is a reference design. No node has been built from it and none has been run on hardware. Every figure in this file is a design figure that comes from a named setting or from arithmetic on a written assumption. None is a reading from a device, and the file reports no result from any place.",
    "",
    "The program in `apps/node` exists and is tested with fakes. The device around it, described below, is only a design.",
  ];
}

export function parts(): string[] {
  return [
    "## What the node is made of",
    "",
    "- A small single-board computer that runs the node program.",
    "- A network link to the receiving URL. The program does not care which kind.",
    "- A battery that keeps the computer alive while mains power is out.",
    "- A solar panel that recharges the battery.",
    "- A charge controller between the panel and the battery.",
    "- A mains sensor: any part that tells the computer whether mains power is present.",
    "",
    "The node watches the mains, not its own battery. It reports the change from mains present to mains absent, and back, during the outage and after it. It is a sentinel witness with no screen.",
  ];
}

export function sources(): string[] {
  return [
    "## Power sources, zone, id, queue and beat",
    "",
    "Exactly one power source is chosen. Each gives one reading per read: present, absent or unknown.",
    "",
    "- `--power-file`: a file whose text is `1` (present) or `0` (absent).",
    "- `--power-command`: a command whose exit code is 0 (present) or 1 (absent).",
    "- `--power-stdin`: one line per reading on stdin, `1` or `0`.",
    "",
    "Anything else, an unreadable file, or a command that cannot start gives unknown. Unknown is never absent, because a broken sensor is not evidence of an outage. An unknown reading makes no report.",
    "",
    "A change counts only after `debounceReads` identical new readings in a row. The first known reading is a starting point, not a change, and makes a beat at once. While the reading stays the same the node makes one beat every `beatSeconds`.",
    "",
    "The zone is typed by the owner: a country code, optionally a hyphen and a short cell of about 100 km. An address or coordinates are refused. The id is random and is kept in a local file, so that it survives a restart.",
    "",
    "Every report goes into a queue on disk first and is then sent, oldest first, with its original time. When the link is down the queue grows up to `queueMaxReports`. At the limit the oldest beat is dropped first, and the oldest change only when no beat is queued. A report that the receiver refuses with a status of 400 to 499 is dropped and counted. Any other failure keeps it queued.",
  ];
}

export function reports(): string[] {
  return [
    "## What the node reports and never stores",
    "",
    "A report holds exactly four fields and nothing else:",
    "",
    "- `charging`: true when mains power is present.",
    "- `t`: the event time, UTC epoch seconds.",
    "- `id`: a random identifier.",
    "- `zone`: the zone the owner typed.",
    "",
    "The node never stores or sends an IP address, a name, an address, coordinates, a device name, a cookie, an account or any analytics. The id file holds the id and nothing else. The queue file holds only reports of the four fields and their kind. Nothing written to the error output holds the id, the zone or a path.",
    "",
    "A report that waits in the queue through a long outage is delivered with its original time. The engine counts an observation in real time only if it arrives inside its late window, so a long queue is a record and not live evidence.",
  ];
}
