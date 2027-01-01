import { describe, expect, it, vi } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Router } from "wouter";
import { PendingAccess } from "@/components/PendingAccess";
import FactoryWelcome from "@/pages/FactoryWelcome";
import { openingAlt } from "@/components/FactoryOpening";
import { ThemeProvider } from "@/contexts/ThemeContext";
import NotFound, { AccessRequired } from "@/pages/NotFound";
import { SampleReported } from "@/components/workspace/Primitives";
import { demoRoute } from "@/lib/visitor-demo";
import { waitingBadge, waitingForAccess } from "@/lib/access-requests";
import { securityEventLabel, sentenceCase } from "@/lib/labels";
import { passportErrorMessage } from "@/lib/passport-errors";
import { wireProfiles } from "./security/contract";

const text = (markup: string) =>
  markup
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
const inRouter = (element: ReturnType<typeof createElement>) =>
  renderToStaticMarkup(createElement(Router, { ssrPath: "/" }, element));

describe("pending Factory access", () => {
  const render = (identityRole?: "user" | "admin") =>
    renderToStaticMarkup(
      createElement(PendingAccess, {
        email: "new.member@example.test",
        identityRole,
        onCheck: vi.fn(async () => true),
        onSignOut: vi.fn(async () => undefined),
      }),
    );

  it("explains the wait, the next steps and offers a way forward", () => {
    const page = text(render());
    expect(page).toContain("Your access is waiting for approval");
    expect(page).toContain("new.member@example.test");
    expect(page).toContain(
      "Send this email address to your Factory administrator.",
    );
    expect(page).toContain(
      "They approve you in Administration, under Users & access.",
    );
    expect(page).toContain("If you’re approved, you sign in once more");
    expect(page).toMatch(/Check again.*Sign out/);
    expect(page).not.toContain("administrator rights");
  });

  it("offers the open demo to a person who belongs to no factory yet", () => {
    expect(text(render())).toContain(
      "Not part of a factory yet? You can try the demo with sample data.",
    );
    expect(render()).toMatch(/<a href="\/demo">\s*Explore the demo/);
  });

  it("tells an Onesa administrator that this factory still needs to approve them", () => {
    expect(text(render("admin"))).toContain(
      "Your Onesa account has administrator rights. This factory still needs an existing Factory administrator to approve you.",
    );
  });
});

describe("people waiting for approval", () => {
  const accounts = [
    { id: 1, onesaAccessPending: true, disabledAt: null },
    { id: 2, onesaAccessPending: false, disabledAt: null },
    { id: 3, onesaAccessPending: true, disabledAt: new Date() },
    { id: 4, onesaAccessPending: null, disabledAt: null },
    { id: 5, onesaAccessPending: true },
  ];

  it("lists only enabled Onesa accounts that still wait", () => {
    expect(waitingForAccess(accounts).map((a) => a.id)).toEqual([1, 5]);
    expect(waitingForAccess(undefined)).toEqual([]);
  });

  it("keeps the navigation badge short and hides it when nobody waits", () => {
    expect(waitingBadge(0)).toBeNull();
    expect(waitingBadge(3)).toBe("3");
    expect(waitingBadge(12)).toBe("9+");
  });
});

describe("welcome page", () => {
  const page = renderToStaticMarkup(
    createElement(ThemeProvider, null, createElement(FactoryWelcome)),
  );

  it("opens with one headline, one main action and described artwork", () => {
    expect(page.match(/<h1/g)).toHaveLength(1);
    expect(page).toContain("<h1>Your factory, in sharp focus.</h1>");
    expect(page.match(/class="opening-primary"/g)).toHaveLength(1);
    expect(page).toMatch(
      /class="opening-primary" href="\/demo">\s*Explore the demo/,
    );
    expect(page).toMatch(
      /<div class="opening-bar">.*?<a href="#\/login">Sign in<\/a>.*?<div class="opening-copy">/s,
    );
    expect(page).toMatch(
      /class="opening-secondary" href="#\/register">\s*Create account/,
    );
    expect(page).toContain(`alt="${openingAlt}"`);
    expect(openingAlt).toMatch(/^Illustration:/);
    expect(text(page)).toContain(
      "The demo shows sample data and needs no account. For your own site, a Factory administrator approves your access before any equipment is shown.",
    );
  });

  it("ships every picture and font the page asks for, in both themes", () => {
    const pictures = [...page.matchAll(/\/images\/[\w/-]+\.webp/g)].map(
      ([path]) => path,
    );
    expect(pictures.length).toBeGreaterThan(7);
    for (const path of new Set(
      pictures.flatMap((path) => [path, path.replace("-light", "-dark")]),
    ))
      expect(existsSync(`client/public${path}`), path).toBe(true);
    for (const font of [
      "onest-latin.woff2",
      "onest-latin-ext.woff2",
      "onest-OFL.txt",
    ])
      expect(existsSync(`client/public/fonts/${font}`), font).toBe(true);
  });

  it("shows real product screenshots labelled as simulated", () => {
    expect(text(page)).toContain(
      "Real screens from Onesa Factory, filled with simulated data.",
    );
    expect(page).toMatch(
      /<img[^>]+src="\/images\/factory-overview-light\.webp"[^>]+alt="Onesa Factory overview of a demo plant/,
    );
    expect(text(page)).toContain("Demo workspace with simulated data");
  });

  it("opens each tool in the demo and names the demo in every link", () => {
    const links = [
      ["assets and devices", "/inventory"],
      ["telemetry and layouts", "/monitoring"],
      ["alerts and incidents", "/alerts"],
      ["maintenance history", "/inventory/asset:104/activity"],
    ];
    // A bare "Open telemetry" would promise data without naming the demo.
    expect(text(page)).not.toMatch(
      /\bOpen (assets|telemetry|alerts|maintenance)(?!.{0,24} in the demo)/,
    );
    for (const [area, path] of links) {
      expect(page).toContain(
        `<a href="/demo#${path}">Open ${area} in the demo</a>`,
      );
      expect(demoRoute(path)).toBe("screen");
    }
  });

  it("sets expectations for approval and links the company's legal pages", () => {
    expect(text(page)).toContain("From sign-up to shop floor");
    expect(text(page)).toContain("Get approved");
    for (const href of [
      "https://onesa.eu/en/impressum",
      "https://onesa.eu/en/privacy",
      "https://onesa.eu/en/accessibility",
      "https://onesa.eu/en/contact",
    ])
      expect(page).toContain(`href="${href}"`);
  });
});

describe("plain labels for stored values", () => {
  it("names security events and states without changing their meaning", () => {
    expect(securityEventLabel("tls.certificate_observed")).toBe(
      "TLS certificate observed",
    );
    expect(securityEventLabel("auth.authentication_failed")).toBe(
      "Authentication failed",
    );
    expect(securityEventLabel("vendor.new_event")).toBe("Vendor new event");
    expect(sentenceCase("late-delivery")).toBe("Late delivery");
    expect(sentenceCase("")).toBe("");
  });

  it("covers every security event the service accepts", () => {
    for (const type of Object.keys(wireProfiles))
      expect(securityEventLabel(type)).not.toMatch(/[._]|^(Auth|Tls) /);
  });
});

describe("coming soon page", () => {
  const page = readFileSync("client/public/coming-soon.html", "utf8");

  it("says plainly that the site is under development and promises no features", () => {
    expect(text(page)).toContain(
      "Coming soon. Onesa Factory is under development",
    );
    expect(page).toContain('content="noindex"');
    expect(page).not.toMatch(/Smart Factory|github|SMS|real-time|v2\.0\.0/i);
  });
});

describe("error and access states", () => {
  it("presents a missing page calmly with useful destinations", () => {
    const page = text(inRouter(createElement(NotFound)));
    expect(page).toContain("We can’t find that page");
    expect(page).toMatch(/Go to Overview.*Assets & devices.*Alerts/);
    expect(page).not.toContain("Sorry");
  });

  it("tells a signed-in person which role a page needs instead of a 404", () => {
    const page = text(
      inRouter(
        createElement(AccessRequired, {
          area: "Firmware & updates",
          requiredRole: "engineer",
          currentRole: "viewer",
        }),
      ),
    );
    expect(page).toContain("You can’t open Firmware & updates");
    expect(page).toContain(
      "Firmware & updates needs the Engineer role or higher. Your role is Viewer.",
    );
    expect(page).not.toContain("404");
  });

  it("explains a wrong or revoked passport link instead of blaming the connection", () => {
    const missing =
      "This passport link is wrong, unpublished or revoked. Ask whoever shared it for a current link.";
    expect(
      passportErrorMessage({ message: "x", data: { code: "BAD_REQUEST" } }),
    ).toBe(missing);
    expect(
      passportErrorMessage({ message: "x", data: { code: "NOT_FOUND" } }),
    ).toBe(missing);
    expect(passportErrorMessage(null)).toBe(missing);
    expect(
      passportErrorMessage({
        message: "The application service is temporarily unavailable.",
        data: { code: "INTERNAL_SERVER_ERROR" },
      }),
    ).toBe("The application service is temporarily unavailable.");
  });

  it("shows a plain empty state before a source reports its first reading", () => {
    expect(
      text(
        renderToStaticMarkup(createElement(SampleReported, { value: null })),
      ),
    ).toBe("No readings yet");
  });
});
