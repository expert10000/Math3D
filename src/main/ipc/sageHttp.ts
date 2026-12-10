/** Retry one stale keep-alive connection for health reads; computations are never replayed. */
export async function fetchSageHttp(url: string, init: RequestInit, healthRead: boolean,
  transport: typeof fetch = fetch): Promise<Response> {
  try { return await transport(url, init); }
  catch (error) {
    const code = (error as { cause?: { code?: string } })?.cause?.code;
    if (!healthRead || init.signal?.aborted || !["UND_ERR_SOCKET", "ECONNRESET", "EPIPE"].includes(code ?? ""))
      throw error;
    return transport(url, init);
  }
}
