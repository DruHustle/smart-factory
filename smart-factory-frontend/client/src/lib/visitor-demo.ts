/**
 * The open demo lives at its own address and in its own document. The choice is
 * made once, from the address, before anything renders: no setting, stored value
 * or control inside the app can turn a workspace into the demo or back.
 */
export const demoPath = "/demo";

export const isDemoPath = (pathname: string) => /^\/demo\/?$/.test(pathname);

/** True only in the document that was opened at the demo address. */
export const visitorDemo =
  typeof window !== "undefined" && isDemoPath(window.location.pathname);

/** A shareable link to one demo screen. */
export const demoHref = (screen = "") =>
  screen ? `${demoPath}#${screen}` : demoPath;

/** Account pages belong to the ordinary site, never to the demo document. */
export const demoSignInHref = "/#/login";
export const demoRegisterHref = "/#/register";

/** Screens a visitor can use. Everything else explains that it needs an account. */
export const demoScreens = [
  "/",
  "/inventory",
  "/monitoring",
  "/alerts",
  "/analytics",
  "/notifications",
] as const;

const accountPages = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/account/password",
];

export type DemoRoute = "screen" | "passport" | "account" | "needs-account";

export function demoRoute(location: string): DemoRoute {
  const path = location.split("?")[0].replace(/\/+$/, "") || "/";
  if (/^\/passport\/demo\/[^/]+$/.test(path)) return "passport";
  if (accountPages.includes(path)) return "account";
  // Older links to devices and assets redirect to the inventory.
  if (/^\/(devices|assets)(\/|$)/.test(path)) return "screen";
  return demoScreens.some(
    (screen) =>
      path === screen || (screen !== "/" && path.startsWith(`${screen}/`)),
  )
    ? "screen"
    : "needs-account";
}

let sampleValuesPaused = false;

/** Pause on Monitoring also stops the demo's own values. Nothing else reads it. */
export const pauseSampleValues = (paused: boolean) => {
  sampleValuesPaused = paused;
};
export const sampleValuesArePaused = () => sampleValuesPaused;

const accountNeededEvent = "onesa-factory:account-needed";

/**
 * Guards an action the demo cannot perform. In the demo it opens a short
 * explanation with a sign-in button and returns true; elsewhere it returns false
 * and the action continues unchanged.
 */
export function accountNeeded(action: string): boolean {
  if (!visitorDemo) return false;
  window.dispatchEvent(new CustomEvent(accountNeededEvent, { detail: action }));
  return true;
}

export function onAccountNeeded(listener: (action: string) => void) {
  const receive = (event: Event) =>
    listener(String((event as CustomEvent).detail));
  window.addEventListener(accountNeededEvent, receive);
  return () => window.removeEventListener(accountNeededEvent, receive);
}
