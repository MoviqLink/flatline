/**
 * The hand-written parts of docs/RADIO.md. They state no limit, no token and no setting by
 * value: those come from the generated sections. Generic wording only: no brand, no model.
 */
import {
  LINE_SETTINGS,
  encodeCachedAnswerLine,
  encodeUnreachableLine,
  encodeWaitLine,
} from "@flatline/compact";
import { code, tok } from "./radio-doc-format.ts";

const LONG = "longLineMaxBytes" satisfies keyof typeof LINE_SETTINGS;
const SHORT = "shortLineMaxBytes" satisfies keyof typeof LINE_SETTINGS;
const long = LINE_SETTINGS[LONG];
const short = LINE_SETTINGS[SHORT];

export const TITLE = "# Radio gateway and compact lines";

export const NOT_TESTED_HEADING = "## Not tested on air";

export function notTested(): string[] {
  return [
    NOT_TESTED_HEADING,
    "",
    "The gateway and the lines have not been tested on air. Nothing here was sent through a radio,",
    "a mesh network or a packet modem. The gateway is a program that reads text and writes text.",
    "Every radio setup below is a design, not a result. Check it on your own equipment first.",
    "",
    "## What this is",
    "",
    "A zone's answer as one line of plain ASCII text, small enough for a low-rate text link, and a",
    "gateway program that reads a typed query from standard input and writes the reply lines to",
    "standard output. The gateway only answers. It never transmits on its own: it writes only as",
    "the reply to an input line, and with no input it writes nothing.",
    "",
    `The long line is limited to ${long.value} bytes (setting ${code(LONG)}, ${long.kind}).`,
    `The short line is limited to ${short.value} bytes (setting ${code(SHORT)}, ${short.kind}).`,
    "Both figures are assumptions taken from the project brief, not limits read from a radio",
    "specification, and neither was checked. If a link has a different limit, change the setting",
    "and run the document script.",
  ];
}

export function figures(): string[] {
  return [
    "## What a figure in a line means",
    "",
    "Every figure in a line is `inferred`: the engine produced it from witnesses, none of it is",
    "official. The time in the line is the time of the data bin, in UTC, and is the observation",
    "time of every figure in that line. A line has no field for the source or the certainty, so",
    `ask for them with ${code("<zone> CREDITS")}. The gateway then sends the credit lines of the`,
    "zone's sources, as written in the source list, one reply line each.",
    "",
    `A line marked ${code(tok(".REC"))} or ${code(tok(".SIM"))} comes from a recorded replay or a`,
    `simulation, not from the live feed. A line marked ${code(tok(".PRV"))} may still change.`,
    "A line never states when power will return.",
  ];
}

export function gatewayReplies(): string[] {
  const age = encodeUnreachableLine(12);
  return [
    "## Replies that are not answers",
    "",
    `When the data source cannot be reached the gateway says so (${code(tok("UNREACHABLE"))}), with`,
    "the age of the cached answer if it has one. A source that cannot be reached is not evidence",
    "of an outage, and these lines carry no level.",
    "",
    "```",
    encodeUnreachableLine(null),
    age,
    encodeCachedAnswerLine("<cached line>", 12),
    encodeWaitLine(30),
    "```",
    "",
    `The last line is the rate-limit reply (${code(tok("WAIT"))}). The rate-limit settings are below.`,
  ];
}

export function piping(): string[] {
  return [
    "## Piping the gateway to a radio",
    "",
    "The gateway reads one query per line on standard input. A line may start with a sender",
    "address, a tab, then the query. The address is used only by the rate limiter, is kept in",
    "memory while its window is open and is never written out. Without an address all queries",
    "share one bucket. It writes the reply lines on standard output, in order.",
    "",
    "```",
    "node apps/radio/src/main.ts --api <url>",
    "node apps/radio/src/main.ts --replay <bundle-file> --at <time>",
    "```",
    "",
    "With `--api <url>` the gateway reads `<url>/api/v1/state.json`, the small state file of the",
    "live reading, and nothing else. It relays the line the reading already published for a zone",
    "(its short line for `SHORT`), lists the zones at watch or confirmed for `OPEN` and answers",
    "`CREDITS` from the credit lines in that file. It keeps one valid copy in memory and asks again",
    "only when the copy is older than a minute. A missing file, a file of the wrong shape or a",
    "reading older than its own stale limit gives the unreachable line, never a live line.",
    "",
    "### Serial text interface of a mesh radio",
    "",
    "Use any program that reads the text messages the radio receives from its serial device and",
    "prints one per line, and any program that sends each line it reads as a text message back.",
    "Put the gateway between them. The names below are placeholders, not products.",
    "",
    "```",
    "<receive-text-from-serial> <serial-device> | node apps/radio/src/main.ts --api <url> \\",
    "  | <send-text-to-serial> <serial-device>",
    "```",
    "",
    "Ask with the zone code alone for the long line. If the radio cuts frames shorter than the",
    "long limit, ask with the short form instead.",
    "",
    "### Packet modem program",
    "",
    "Use a modem program that can run a command for each received message, pass the message text",
    "to the command and send the command's output as the reply. Run the gateway as that command,",
    "or put it in a pipe in the same way as above. Ask with the short form, for example",
    `${code("ES SHORT")}: the gateway chooses the size from the query, not from the link.`,
    "",
    "Both setups need a program that exits cleanly when its input ends: the gateway drains and",
    "exits with code 0 when standard input closes.",
  ];
}

export function rules(): string[] {
  return [
    "## Station identification and band rules",
    "",
    "The line carries no call sign and no other identifier. The gateway holds no radio: it opens",
    "no serial port and no modem. Station identification is therefore the duty of the operator's",
    "equipment or the operator. Content rules, who may send what and on whose behalf, duty-cycle",
    "limits and encryption rules differ by country and by band, for amateur and licence-free",
    "bands alike. Flatline verified nothing about the rules of any country. Check yours before",
    "you connect the gateway to a transmitter. The rate limits below are settings for that reason.",
  ];
}
