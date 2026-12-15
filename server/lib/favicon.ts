import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * Descarga el favicon de un dominio de cliente (para mostrarlo en el panel sin depender
 * de servicios de terceros). Protecciones: solo HTTPS, sin IPs privadas/internas,
 * tiempo y tamaño máximos, y caché en memoria (incluye los fallos).
 */
const cache = new Map<string, { at: number; data: Buffer | null; type: string }>();
const TTL = 24 * 3_600_000;
const MAX_BYTES = 150_000;

function isPrivate(ip: string) {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number) as [number, number];
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  if (v.startsWith("::ffff:")) return isPrivate(v.slice(7));
  return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80");
}

export function normalizeHost(input: string | null | undefined) {
  if (!input) return null;
  let h = input.trim().toLowerCase();
  try {
    h = new URL(/^[a-z]+:\/\//.test(h) ? h : `https://${h}`).hostname;
  } catch {
    return null;
  }
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h) && !/\.(local|internal|lan)$/.test(h) ? h : null;
}

async function safeFetch(url: string, hops = 0): Promise<{ data: Buffer; type: string } | null> {
  const u = new URL(url);
  if (u.protocol !== "https:") return null;
  const addrs = await lookup(u.hostname, { all: true }).catch(() => []);
  if (!addrs.length || addrs.some((a) => isPrivate(a.address))) return null;
  const res = await fetch(u, {
    redirect: "manual",
    signal: AbortSignal.timeout(4000),
    headers: { "User-Agent": "Mozilla/5.0 (compatible; VektraControl/1.0)", Accept: "image/*" },
  });
  if (res.status >= 300 && res.status < 400 && hops < 2) {
    const loc = res.headers.get("location");
    return loc ? safeFetch(new URL(loc, u).toString(), hops + 1) : null;
  }
  const type = res.headers.get("content-type") ?? "";
  if (!res.ok || !/^image\//.test(type)) return null;
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > MAX_BYTES) return null;
  const data = Buffer.from(await res.arrayBuffer());
  return data.length > 0 && data.length <= MAX_BYTES ? { data, type } : null;
}

export async function getFavicon(host: string) {
  const hit = cache.get(host);
  if (hit && Date.now() - hit.at < TTL) return hit.data ? hit : null;
  let result: { data: Buffer; type: string } | null = null;
  try {
    result = await safeFetch(`https://${host}/favicon.ico`);
  } catch {
    result = null;
  }
  if (cache.size > 300) cache.delete(cache.keys().next().value!);
  const entry = { at: Date.now(), data: result?.data ?? null, type: result?.type ?? "" };
  cache.set(host, entry);
  return result ? entry : null;
}
