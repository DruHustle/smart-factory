/** Keeps the demo document away from the API, cookies and saved workspace settings. */

class MemoryStorage implements Storage {
  private values = new Map<string, string>();
  get length() {
    return this.values.size;
  }
  clear() {
    this.values.clear();
  }
  getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  key(index: number) {
    return [...this.values.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.values.delete(key);
  }
  setItem(key: string, value: string) {
    this.values.set(key, String(value));
  }
}

const apiPath = /^\/(api|trpc|health)(\/|$)/;

export type DemoRequest =
  | { kind: "file"; url: string }
  | { kind: "refused"; reason: string };

/** Only public files of this site may be read. An API address is never contacted. */
export function demoRequest(
  input: string,
  method: string,
  origin: string,
  bundledFiles: Record<string, string> = {},
): DemoRequest {
  const url = new URL(input, origin);
  if (url.protocol === "blob:" || url.protocol === "data:")
    return { kind: "file", url: url.href };
  if (url.origin !== origin)
    return { kind: "refused", reason: "The demo contacts no other service." };
  const bundled = bundledFiles[url.pathname];
  if (bundled) return { kind: "file", url: new URL(bundled, origin).href };
  if (apiPath.test(url.pathname))
    return { kind: "refused", reason: "The demo makes no API request." };
  if (method.toUpperCase() !== "GET")
    return { kind: "refused", reason: "The demo sends no data." };
  return { kind: "file", url: url.href };
}

const refuse = (what: string) =>
  function refused(): never {
    throw new Error(`${what} is unavailable in the demo.`);
  };

export function isolateDemo(bundledFiles: Record<string, string>) {
  const theme = ["theme-preference", "theme"].map((key) => {
    try {
      return [key, window.localStorage.getItem(key)] as const;
    } catch {
      return [key, null] as const;
    }
  });
  for (const name of ["localStorage", "sessionStorage"] as const)
    Object.defineProperty(window, name, {
      configurable: true,
      value: new MemoryStorage(),
    });
  // Reading the visitor's own light or dark choice is the only thing shared.
  for (const [key, value] of theme)
    if (value) window.localStorage.setItem(key, value);

  Object.defineProperty(document, "cookie", {
    configurable: true,
    get: () => "",
    set: () => {},
  });

  const readFile = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const request = demoRequest(
      input instanceof Request ? input.url : String(input),
      init?.method ?? (input instanceof Request ? input.method : "GET"),
      window.location.origin,
      bundledFiles,
    );
    if (request.kind === "refused") throw new TypeError(request.reason);
    return readFile(request.url, {
      signal:
        init?.signal ?? (input instanceof Request ? input.signal : undefined),
      credentials: "omit",
    });
  };
  // Nothing in the demo uses these. Refusing them keeps that true.
  window.XMLHttpRequest = refuse(
    "XMLHttpRequest",
  ) as unknown as typeof XMLHttpRequest;
  window.WebSocket = refuse("WebSocket") as unknown as typeof WebSocket;
  window.EventSource = refuse("EventSource") as unknown as typeof EventSource;
  navigator.sendBeacon = () => false;
}
