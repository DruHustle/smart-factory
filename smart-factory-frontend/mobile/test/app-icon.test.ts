import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("both launchers use high-resolution Factory artwork", () => {
  const { expo } = JSON.parse(readFileSync("app.json", "utf8"));
  for (const path of [expo.ios.icon ?? expo.icon, expo.android.icon ?? expo.icon]) {
    assert.equal(path, "./assets/icon.png");
  }
  const png = readFileSync(expo.icon);
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(png.readUInt32BE(16), png.readUInt32BE(20));
  assert.ok(png.readUInt32BE(16) >= 1024);
  assert.equal(png[25], 2, "Factory launcher must be RGB without an alpha channel");
});
