// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

describe("test setup", () => {
  it("renders under jsdom with jest-dom matchers", () => {
    render(<p>ok</p>);
    expect(screen.getByText("ok")).toBeInTheDocument();
  });
});
