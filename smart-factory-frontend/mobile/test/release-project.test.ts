import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { IOSConfig } from "expo/config-plugins";
import { title } from "../src/config";

test("Expo generates the same Factory project for installation and signing", () => {
  const app = JSON.parse(readFileSync("app.json", "utf8")).expo;
  const release = JSON.parse(readFileSync("../../.github/mobile-release.json", "utf8"));
  const workflow = readFileSync("../../.github/workflows/operator-native.yml", "utf8");
  const scheme = IOSConfig.XcodeUtils.sanitizedName(app.name);

  assert.equal(app.name, title);
  assert.equal(release.scheme, scheme);
  assert.equal(release.xcodeContainer, `ios/${scheme}.xcworkspace`);
  assert.ok(workflow.includes(`-workspace ${release.xcodeContainer} -scheme ${scheme} `));
  assert.ok(workflow.includes(`Release-iphonesimulator/${scheme}.app`));
  for (const id of [release.appId, app.android.package, app.ios.bundleIdentifier]) {
    assert.equal(id, "onesa.factory");
  }
  assert.equal(app.scheme, "eu.onesa.factory");
  assert.ok(workflow.includes(`adb shell am start -W -n ${release.appId}/.MainActivity`));
  assert.ok(workflow.includes(`xcrun simctl launch "$phone" ${release.appId}`));
});
