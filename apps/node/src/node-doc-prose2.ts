/** More prose of docs/NODE.md: budget text, running, adapter status, open assumptions, cuts. */
import { code } from "./node-doc-format.ts";

export function budgetIntro(): string[] {
  return [
    "## Power budget",
    "",
    "Every number below is a setting with its default, or arithmetic on the assumptions in the second table. The arithmetic is written in the last column and is computed by the generator. The assumptions are design figures for sizing and are not readings from hardware. Change one and the whole budget changes with it.",
    "",
    "The budget covers energy for the load, the battery, the panel, report traffic and the disk queue. There is no line length in it, because the node has no radio line.",
  ];
}

export function running(): string[] {
  return [
    "## How to run the node",
    "",
    `Run ${code("node src/main.ts")} in ${code("apps/node")} with the options below. A wrong set of options prints one line on how to start and exits with code 2. The refusal never repeats a value, so a typed address or a URL with a token is not copied.`,
    "",
    "See [Local UPS setup and verification / Montaje y verificación de un SAI local](NUT.md).",
  ];
}

export function adapterStatus(): string[] {
  return [
    "## Sentinel adapter status",
    "",
    "The adapter that turns these reports into engine observations is not yet built. It is gated on the engine session being finished. Until it exists, the receiving URL has nothing behind it in this repository: The Worker has no sentinel intake yet. The node can be run against any URL that accepts a JSON body.",
  ];
}

export function unverified(): string[] {
  return [
    "## Assumptions not checked",
    "",
    "- Whether a given board exposes a power-supply status file, and what it is called, was not checked. The file source is an option for hardware that has one. Otherwise use a command or stdin.",
    "- Whether a given mains sensor gives a clean `1` or `0`, or bounces on a weak supply, was not checked. That is what the debounce is for.",
    "- The load of any board, link or sensor, the sun hours of any place and the efficiency figures are assumptions. They were not checked against a datasheet or a device.",
    "- Whether a network link stays up on battery during a regional outage was not checked. The queue exists because it may not.",
  ];
}

export function notBuilt(): string[] {
  return [
    "## Not built",
    "",
    "- The node's compact report line.",
    "- The node's radio output.",
    "",
    "The user cut both. The node delivers to a URL and keeps a disk queue only. It prints no compact line and has no radio output, and the low-power radio is not part of the node described here. `packages/compact` has no encoder or decoder for a sentinel report. The gateway in `apps/radio` answers queries about a zone and is a separate program.",
  ];
}
