/** Sends to the owner's channel. An error never holds the address, which is a secret. */
export async function toDiscord(hook: string | undefined, init: { body: BodyInit; headers?: HeadersInit }, timeoutMs = 15_000): Promise<void> {
  if (!hook || !/^https:\/\/(\w+\.)?discord(app)?\.com\/api\/webhooks\//.test(hook)) throw new Error('DISCORD_REPORTS is not set to a webhook address');
  let status: number;
  try {
    status = (await fetch(hook, { method: 'POST', ...init, signal: AbortSignal.timeout(timeoutMs) })).status;
  } catch {
    throw new Error('Discord could not be reached');
  }
  if (status < 200 || status > 299) throw new Error(`Discord answered HTTP ${status}`);
}
