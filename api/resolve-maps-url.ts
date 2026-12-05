type ApiRequest = {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  headers?: Record<string, string | string[] | undefined>;
};

type ApiResponse = {
  setHeader(name: string, value: string): void;
  status(code: number): ApiResponse;
  json(body: unknown): ApiResponse;
};

declare const process: { env: Record<string, string | undefined> };

const REDIRECT_LIMIT = 5;
const RATE_LIMIT = 30;
const RATE_WINDOW_MS = 60_000;

/**
 * Durable rate-limit store. Vercel KV and Upstash both expose the same REST
 * protocol, so either set of variable names works. Without them the counter
 * falls back to the per-instance Map below, which resets on every cold start.
 */
const KV_REST_URL =
  process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL ?? "";
const KV_REST_TOKEN =
  process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN ?? "";
const HAS_DURABLE_STORE = Boolean(KV_REST_URL && KV_REST_TOKEN);
const DURABLE_TIMEOUT_MS = 1_500;
const CACHE_TTL_MS = 5 * 60_000;
const MAX_URL_LENGTH = 2_048;
const GOOGLE_MAPS_HOSTS = new Set([
  "maps.app.goo.gl",
  "goo.gl",
  "maps.google.com",
  "google.com",
  "www.google.com",
  "maps.google.co.in",
  "www.google.co.in",
]);

const rateBuckets = new Map<string, { startedAt: number; count: number }>();
const resolvedUrlCache = new Map<string, { url: string; createdAt: number }>();

function isAllowedGoogleHost(hostname: string): boolean {
  return GOOGLE_MAPS_HOSTS.has(hostname.toLowerCase());
}

function isGoogleMapsShareUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      (url.hostname === "maps.app.goo.gl" ||
        (url.hostname === "goo.gl" && url.pathname.startsWith("/maps")))
    );
  } catch {
    return false;
  }
}

function getRequestIp(req: ApiRequest): string {
  const forwarded = req.headers?.["x-forwarded-for"];
  const value = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  return typeof value === "string" ? value.split(",")[0].trim() : "unknown";
}

function rateLimitKey(ip: string, now: number): string {
  // One counter per IP per fixed window; the key expires on its own.
  const windowId = Math.floor(now / RATE_WINDOW_MS);
  const safeIp = ip.replace(/[^a-zA-Z0-9:._-]/g, "_").slice(0, 64);
  return `maparte:maps-url:rl:${safeIp}:${windowId}`;
}

/**
 * Increments the shared counter. Returns null when the durable store is not
 * configured or did not answer, so the caller can fall back to memory instead
 * of failing the request open.
 */
async function takeDurableRateLimit(
  ip: string,
  now: number,
): Promise<boolean | null> {
  if (!HAS_DURABLE_STORE) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DURABLE_TIMEOUT_MS);
  try {
    const response = await fetch(`${KV_REST_URL}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${KV_REST_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", rateLimitKey(ip, now)],
        ["EXPIRE", rateLimitKey(ip, now), "120", "NX"],
      ]),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const payload: unknown = await response.json();
    const count = Number(
      Array.isArray(payload)
        ? (payload[0] as { result?: unknown } | undefined)?.result
        : NaN,
    );
    if (!Number.isFinite(count)) return null;
    return count <= RATE_LIMIT;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function takeRateLimit(ip: string, now: number): boolean {
  if (rateBuckets.size > 10_000) {
    for (const [key, bucket] of rateBuckets) {
      if (now - bucket.startedAt >= RATE_WINDOW_MS) rateBuckets.delete(key);
    }
    while (rateBuckets.size > 10_000) {
      const oldest = rateBuckets.keys().next().value;
      if (oldest === undefined) break;
      rateBuckets.delete(oldest);
    }
  }

  const bucket = rateBuckets.get(ip);
  if (!bucket || now - bucket.startedAt >= RATE_WINDOW_MS) {
    rateBuckets.set(ip, { startedAt: now, count: 1 });
    return true;
  }
  if (bucket.count >= RATE_LIMIT) return false;
  bucket.count += 1;
  return true;
}

async function expandGoogleMapsUrl(input: string): Promise<string | null> {
  let current = new URL(input);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4_000);

  try {
    for (let hop = 0; hop <= REDIRECT_LIMIT; hop += 1) {
      if (current.protocol !== "https:" || !isAllowedGoogleHost(current.hostname)) {
        return null;
      }

      const response = await fetch(current, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "MapArte link resolver/1.0 (https://www.maparte.com)",
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        await response.body?.cancel().catch(() => undefined);
        if (!location || hop === REDIRECT_LIMIT) return null;
        current = new URL(location, current);
        continue;
      }

      if (!response.ok || !current.pathname.includes("/maps")) return null;
      return current.toString();
    }
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "private, max-age=300");

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const query = req.query?.url;
  const input = typeof query === "string" ? query : "";
  if (!input || input.length > MAX_URL_LENGTH || !isGoogleMapsShareUrl(input)) {
    return res.status(400).json({ error: "Only HTTPS Google Maps share links are supported" });
  }

  const now = Date.now();
  const cached = resolvedUrlCache.get(input);
  if (cached && now - cached.createdAt < CACHE_TTL_MS) {
    return res.status(200).json({ expandedUrl: cached.url });
  }
  if (resolvedUrlCache.size > 1_000) {
    for (const [key, entry] of resolvedUrlCache) {
      if (now - entry.createdAt >= CACHE_TTL_MS) resolvedUrlCache.delete(key);
    }
    while (resolvedUrlCache.size > 1_000) {
      const oldest = resolvedUrlCache.keys().next().value;
      if (oldest === undefined) break;
      resolvedUrlCache.delete(oldest);
    }
  }

  const requestIp = getRequestIp(req);
  const durableAllowed = await takeDurableRateLimit(requestIp, now);
  const allowed =
    durableAllowed === null ? takeRateLimit(requestIp, now) : durableAllowed;
  if (!allowed) {
    res.setHeader("Retry-After", "60");
    return res.status(429).json({ error: "Too many link lookups. Try again shortly." });
  }

  try {
    const expandedUrl = await expandGoogleMapsUrl(input);
    if (!expandedUrl) {
      return res.status(400).json({ error: "The link did not resolve to Google Maps" });
    }
    resolvedUrlCache.set(input, { url: expandedUrl, createdAt: now });
    return res.status(200).json({ expandedUrl });
  } catch {
    return res.status(400).json({ error: "Unable to resolve Google Maps link" });
  }
}
