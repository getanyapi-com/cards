const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

// Returns true when the visitor passed the challenge. A missing secret means
// the deployment is not gated (local development), so the caller decides
// whether to call this at all.
export async function verifyTurnstile(
  secret: string,
  token: string,
  remoteIp: string | undefined,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  if (!token) return false;
  const form = new FormData();
  form.append('secret', secret);
  form.append('response', token);
  if (remoteIp) form.append('remoteip', remoteIp);
  try {
    const res = await fetchImpl(VERIFY_URL, { method: 'POST', body: form });
    const body = (await res.json()) as { success?: boolean };
    return body.success === true;
  } catch {
    // Cloudflare being unreachable is not the visitor's fault, but letting the
    // request through would make the gate optional. Fail closed.
    return false;
  }
}
