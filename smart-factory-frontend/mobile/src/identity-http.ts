type IdentityReply<T> = { ok: true; payload: T } | { ok: false; status: number };

export async function identityRequest<T>(
  url: string,
  init: RequestInit = {},
  timeoutMs = 10_000,
): Promise<IdentityReply<T>> {
  const controller = new AbortController();
  async function read(): Promise<IdentityReply<T>> {
    const response = await fetch(url, { ...init, signal: controller.signal });
    if (!response.ok) return { ok: false, status: response.status };
    return { ok: true, payload: await response.json() };
  }
  // Some native transports do not reject promptly when aborted.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error("Onesa sign-in timed out. Please try again."));
      controller.abort();
    }, timeoutMs);
  });
  try {
    return await Promise.race([read(), deadline]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
