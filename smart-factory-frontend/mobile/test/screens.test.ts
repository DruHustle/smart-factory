import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { actionSummary, sampleTime, sentenceCase } from "../src/labels";
import { dark, light, openingTheme } from "../src/theme-colors";

const screens = [
  "App.tsx",
  ...readdirSync("src")
    .filter((name) => name.endsWith(".tsx"))
    .map((name) => "src/" + name),
].map((name) => ({ name, source: readFileSync(name, "utf8") }));
const app = readFileSync("App.tsx", "utf8");

test("the opening keeps every way in and says who approves access", () => {
  for (const text of [
    "Your factory, in sharp focus.",
    '"Sign in"',
    "Create account",
    "Request administrator access",
    "Recover account",
    "Delete account",
    "Privacy",
    "For your own site, a Factory administrator approves your access before any equipment is shown.",
  ])
    assert.ok(app.includes(text), text);
  assert.ok(app.indexOf('"Sign in"') < app.indexOf("Create account\n"));
  assert.ok(existsSync("assets/opening.jpg"));
  assert.ok(existsSync("assets/lockup-mark.png"));
});

test("a person waiting for approval learns what happens next", () => {
  for (const text of [
    "A Factory administrator must approve access to this factory",
    "sign out and sign in again",
  ])
    assert.ok(app.includes(text), text);
});

test("screens use the product controls and name", () => {
  for (const { name, source } of screens) {
    const core = /import \{([^}]*)\} from "react-native"/.exec(source)?.[1];
    assert.ok(!/\bButton\b/.test(core ?? ""), name + " uses a default button");
    assert.ok(!/Smart ?Factory/.test(source), name + " uses the old name");
  }
});

test("tab labels stay on one line and the lockup stays in its row", () => {
  const ui = readFileSync("src/ui.tsx", "utf8");
  assert.match(ui, /numberOfLines=\{1\}\s+maxFontSizeMultiplier=\{1\.3\}/);
  const lockup = readFileSync("src/BrandLockup.tsx", "utf8");
  assert.match(lockup, /maxFontSizeMultiplier=\{1\.25\}\s+numberOfLines=\{1\}/);
});

test("the page makes room for the keyboard once on each system", () => {
  // Android needs the page shortened. The iPhone page makes room itself, so only one of them acts.
  assert.match(
    app,
    /<KeyboardAvoidingView[^>]*behavior="padding"\s+enabled=\{Platform\.OS === "android"\}\s+style=\{\{ flex: 1 \}\}\s*>\s*<ScrollView[^>]*\sautomaticallyAdjustKeyboardInsets\s/,
  );
  // The tab bar stays behind the keyboard instead of taking space above it.
  assert.match(app, /<\/ScrollView>\s*<\/KeyboardAvoidingView>/);
  const [page, rest] = app.split("</KeyboardAvoidingView>");
  assert.match(page ?? "", /<TextInput\s/);
  assert.match(rest ?? "", /<TabBar\s/);
  // On iPhone a long text moves the page along instead of growing behind the keyboard.
  assert.match(
    app,
    /\smultiline\s+(?:\/\/[^\n]*\s+)?scrollEnabled=\{false\}\s+maxLength=\{1000\}/,
  );
});

test("stored values read as plain words and unknown values stay visible", () => {
  assert.equal(
    actionSummary({
      status: "in_progress",
      ownerName: "Sample engineer",
      dueDate: "2026-12-30",
    }),
    "In progress · Sample engineer · Due 2026-12-30",
  );
  assert.equal(
    actionSummary({ status: "on_hold", ownerName: null, dueDate: null }),
    "On hold · Owner unavailable · No due date",
  );
  assert.equal(
    sentenceCase("source_connection_offline"),
    "Source connection offline",
  );
  assert.equal(sampleTime(Number.NaN), "Unknown sample time");
  assert.notEqual(sampleTime(0), "Unknown sample time");
});

function contrast(a: string, b: string) {
  const [x = 0, y = 0] = [a, b]
    .map((hex) => {
      const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    })
    .sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

test("text keeps at least 4.5:1 in light, in dark and over the artwork ink", () => {
  for (const p of [light, dark]) {
    for (const text of [p.text, p.muted, p.brandSoft])
      for (const ground of [p.canvas, p.surface])
        assert.ok(contrast(text, ground) >= 4.5, text + " on " + ground);
    assert.ok(contrast(p.onBrand, p.brand) >= 4.5);
  }
  assert.ok(contrast(openingTheme.text, openingTheme.ink) >= 4.5);
  assert.ok(contrast(openingTheme.soft, openingTheme.ink) >= 4.5);
  assert.ok(contrast(openingTheme.onAccent, openingTheme.accent) >= 4.5);
});
