export async function safeReadJson<T>(res: Response): Promise<T> {
  const raw = await res.text();
  const contentType = res.headers.get('content-type') || '';
  if (!raw || raw.trim().length === 0) {
    throw new Error(`Empty response from server (HTTP ${res.status})`);
  }
  const trimmed = raw.trim();
  if (
    trimmed.startsWith('<') ||
    (!contentType.includes('application/json') && !trimmed.startsWith('{') && !trimmed.startsWith('['))
  ) {
    throw new Error(
      res.status >= 500
        ? `Market API temporarily unavailable (HTTP ${res.status}). Please retry shortly.`
        : `Unexpected non-JSON response from market API (HTTP ${res.status}).`
    );
  }
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new Error(`Invalid JSON payload from market API (HTTP ${res.status}).`);
  }
}

export async function fetchJson<T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> {
  const res = await fetch(input, init);
  const data = await safeReadJson<T & { error?: string }>(res);
  if (!res.ok) {
    throw new Error(data.error || `Request failed (HTTP ${res.status})`);
  }
  return data;
}
