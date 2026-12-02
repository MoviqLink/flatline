// @vitest-environment node
// Tests of the scanners themselves: each rule has one fixture that must fail and one that must pass.
import { describe, expect, it } from "vitest";
import {
  effectFindings,
  emojiFindings,
  fetchFindings,
  foreignUrlFindings,
  hexColourFindings,
  importFindings,
  motionFindings,
  serviceFindings,
} from "./rules";
import { findAll, stripComments, type SourceFile } from "./scan";

const file = (path: string, text: string): SourceFile => ({ path, text });
const ts = (text: string): SourceFile[] => [file("src/x/a.ts", text)];
const css = (text: string): SourceFile[] => [file("src/x/a.css", text)];

describe("scanner fixtures", () => {
  it("motion: flags infinite in CSS and a setInterval call; passes a comment about it", () => {
    expect(motionFindings(css("a { animation-iteration-count: infinite; }"))).toHaveLength(1);
    expect(motionFindings(ts("setInterval(() => 1, 5);"))).toHaveLength(1);
    expect(motionFindings(ts("// no setInterval(here)\nconst a = 1;"))).toHaveLength(0);
    expect(
      motionFindings([file("src/x/a.test.ts", "expect(Infinity); // infinite input")]),
    ).toHaveLength(0);
  });
  it("foreign URL: flags an unlisted origin and a protocol-relative one; passes the svg namespace", () => {
    expect(foreignUrlFindings(ts('const u = "https://cdn.example.com/lib.js";'))).toHaveLength(1);
    expect(foreignUrlFindings(css("a { background: url(//cdn.example.com/a.png); }"))).toHaveLength(
      1,
    );
    expect(foreignUrlFindings(ts('const ns = "http://www.w3.org/2000/svg";'))).toHaveLength(0);
  });
  it("foreign URL: an allow-list entry is bound to its file", () => {
    const url = "https://wspr.live";
    const listed = file("src/test-support/iberia-test-bundle.ts", `const u = "${url}";`);
    expect(foreignUrlFindings([listed])).toHaveLength(0);
    expect(foreignUrlFindings([file("src/App.tsx", `const u = "${url}";`)])).toHaveLength(1);
  });
  it("fetch: flags an absolute literal and a URL constant; passes a relative one", () => {
    expect(fetchFindings(ts('fetch("https://a.example/x");'))).toHaveLength(1);
    expect(fetchFindings(ts('const DATA_URL = "//a.example/x";'))).toHaveLength(1);
    expect(
      fetchFindings(ts('const DATA_URL = "catalog/index.json"; fetchImpl("/method.json");')),
    ).toHaveLength(0);
  });
  it("hex colour: flags a literal in code and CSS outside the token files; passes tokens.ts and encoded colours", () => {
    expect(hexColourFindings(ts('const c = "#F2B84B";'))).toHaveLength(1);
    expect(hexColourFindings(css("a { color: #fff; }"))).toHaveLength(1);
    expect(hexColourFindings([file("src/styles/tokens.ts", 'const c = "#F2B84B";')])).toHaveLength(
      0,
    );
    expect(hexColourFindings(ts("const a = 'stroke=%235b6475 &#x27;';"))).toHaveLength(0);
  });
  it("effects: flags gradient, glow and a keyframe animation; passes plain CSS and a comment", () => {
    expect(effectFindings(css("a { background: linear-gradient(red, blue); }"))).toHaveLength(1);
    expect(effectFindings(css("a { box-shadow: 0 0 4px red; }"))).toHaveLength(1);
    expect(effectFindings(css("a { animation: spin 1s; }"))).toHaveLength(1);
    expect(effectFindings(css("/* no glow */ a { color: red; transition: none; }"))).toHaveLength(
      0,
    );
  });
  it("imports: flags a chart library; passes the dependency plan and relative imports", () => {
    expect(importFindings(ts('import { Chart } from "chart.js";'))).toHaveLength(1);
    expect(importFindings(ts('import * as d3 from "d3";'))).toHaveLength(1);
    expect(
      importFindings(
        ts(
          'import { useState } from "react"; import "@fontsource/ibm-plex-sans/400.css"; import "./a.js";',
        ),
      ),
    ).toHaveLength(0);
  });
  it("services: flags a cookie write, a font host and a remote import; passes a cookie read in a comment", () => {
    expect(serviceFindings(ts('document.cookie = "a=1";'))).toHaveLength(1);
    expect(
      serviceFindings(css('a { src: url("https://fonts.gstatic.com/x.woff2"); }')),
    ).toHaveLength(1);
    expect(serviceFindings(css('@import "x.css";'))).toHaveLength(1);
    expect(serviceFindings(ts("// document.cookie = nothing\nconst a = 1;"))).toHaveLength(0);
  });
  it("emoji: flags a pictograph; passes arrows and plain text", () => {
    expect(emojiFindings(ts('const a = "\u{1F4A1}";'))).toHaveLength(1);
    expect(emojiFindings(ts('const a = "\u2192 ok";'))).toHaveLength(0);
  });
  it("stripComments keeps line numbers and keeps `//` inside strings", () => {
    const out = stripComments('/* a\nb */ const u = "http://x.y"; // tail');
    expect(out.split("\n")).toHaveLength(2);
    expect(out).toContain("http://x.y");
    expect(out).not.toContain("tail");
    expect(findAll(file("a.ts", "a\nb setInterval(x)"), /setInterval/)[0]?.line).toBe(2);
  });
});
