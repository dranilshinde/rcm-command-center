import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";

const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8")) as {
  name: string;
  start_url: string;
  display: string;
  shortcuts: Array<{ url: string }>;
};

describe("mobile home-screen access", () => {
  it("opens normal sign-in rather than bypassing account access", () => {
    expect(manifest.start_url).toBe("/auth");
  });
  it("uses standalone home-screen support for RCM Buddy", () => {
    expect(manifest.name).toBe("RCM Buddy");
    expect(manifest.display).toBe("standalone");
  });
  it("only offers shortcuts to existing operational desks", () => {
    expect(manifest.shortcuts.map((shortcut) => shortcut.url)).toEqual([
      "/field-submission",
      "/work-queue",
      "/claims",
      "/notifications",
    ]);
  });
  it("does not add an offline app-shell worker", () => {
    expect(existsSync("public/sw.js")).toBe(false);
    expect(existsSync("public/service-worker.js")).toBe(false);
  });
});
