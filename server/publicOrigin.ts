/**
 * Public origin advertised to agents in x402 / MCP / discovery responses.
 *
 * Internal MCP fetches stay on 127.0.0.1 (see resolveInternalMcpBaseUrl).
 * Client-facing URLs must never use that loopback address.
 *
 * Forwarded host and proto are honored only when Express trusts the
 * connecting proxy AND the host is an allowlisted public host. Anything
 * else (spoofed Host, loopback, private IPs, dev ports) falls back to
 * https://stockbloc.ai.studio.
 */

export const CANONICAL_PUBLIC_ORIGIN = 'https://stockbloc.ai.studio';

const ALLOWED_PUBLIC_HOSTS = new Set([
  'stockbloc.ai.studio',
  'www.stockbloc.ai.studio',
]);

/** Ports that must never appear on an advertised payment or discovery URL. */
const INTERNAL_DEV_PORTS = new Set([
  '3000',
  '3001',
  '3333',
  '4000',
  '4173',
  '5000',
  '5173',
  '5174',
  '8000',
  '8080',
  '8081',
  '8443',
  '8888',
  '9000',
  '9090',
  '24678',
]);

type HeaderValue = string | string[] | undefined;

export type PublicOriginRequest = {
  app?: { get?: (key: string) => unknown };
  get?: (name: string) => string | undefined;
  headers?: Record<string, HeaderValue>;
  protocol?: string;
  secure?: boolean;
  originalUrl?: string;
  url?: string;
  socket?: { remoteAddress?: string; encrypted?: boolean };
  connection?: { remoteAddress?: string; encrypted?: boolean };
};

function headerFirst(req: PublicOriginRequest, name: string): string | undefined {
  const fromGetter = req.get?.(name);
  const raw = (typeof fromGetter === 'string' && fromGetter.trim())
    ? fromGetter
    : req.headers?.[name] ?? req.headers?.[name.toLowerCase()];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string') return undefined;
  const first = value.split(',')[0]?.trim();
  return first || undefined;
}

function isPrivateOrLoopbackIp(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === '::1' || h === '::' || h === '0:0:0:0:0:0:0:1') return true;
  if (h.startsWith('::ffff:')) {
    return isPrivateOrLoopbackIp(h.slice('::ffff:'.length));
  }
  if (/^(fc|fd|fe[89ab]|ff)/i.test(h)) return true;

  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const parts = m.slice(1).map((n) => Number(n));
  if (parts.some((n) => n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

export function isInternalHostname(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/\.+$/, '').replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (h === 'localhost' || h.endsWith('.localhost')) return true;
  if (h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (h === 'metadata.google.internal' || h === 'metadata.goog' || h === 'metadata') return true;
  if (h === 'host.docker.internal' || h === 'kubernetes.default' || h === 'kubernetes.default.svc') return true;
  return isPrivateOrLoopbackIp(h);
}

function extraAllowedHosts(): Set<string> {
  const extra = new Set<string>();
  for (const envName of ['PUBLIC_ORIGIN', 'CANONICAL_ORIGIN']) {
    const raw = process.env[envName];
    if (!raw) continue;
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
      const host = parsed.hostname.toLowerCase();
      if (!isInternalHostname(host)) extra.add(host);
    } catch {
      // Ignore malformed env overrides.
    }
  }
  return extra;
}

function isAllowedPublicHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.+$/, '');
  if (ALLOWED_PUBLIC_HOSTS.has(host)) return true;
  return extraAllowedHosts().has(host);
}

/**
 * True only when the app trusts the immediate connecting peer (Express
 * `trust proxy`). Requests with no app or no socket are not trusted, so
 * unit-level spoofed X-Forwarded-* headers cannot rewrite public URLs.
 */
export function requestTrustsForwardedHeaders(req: PublicOriginRequest | null | undefined): boolean {
  if (!req?.app || typeof req.app.get !== 'function') return false;
  const addr = req.socket?.remoteAddress || req.connection?.remoteAddress;
  if (!addr) return false;
  const trust = req.app.get('trust proxy fn');
  if (typeof trust === 'function') {
    try {
      return trust(addr, 0) === true;
    } catch {
      return false;
    }
  }
  const setting = req.app.get('trust proxy');
  if (setting === true) return true;
  if (typeof setting === 'number') return setting > 0;
  return false;
}

function parseHostHeader(raw: string | undefined): { hostname: string; port?: string } | null {
  if (!raw) return null;
  const value = raw.split(',')[0].trim();
  if (!value || value.length > 255 || /[\s/@\\]/.test(value)) return null;
  try {
    const parsed = new URL(`http://${value}`);
    if (!parsed.hostname) return null;
    return { hostname: parsed.hostname, port: parsed.port || undefined };
  } catch {
    return null;
  }
}

export function sanitizePublicOrigin(origin: string | null | undefined): string {
  if (!origin || typeof origin !== 'string') return CANONICAL_PUBLIC_ORIGIN;
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return CANONICAL_PUBLIC_ORIGIN;
  }
  if (parsed.username || parsed.password) return CANONICAL_PUBLIC_ORIGIN;
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return CANONICAL_PUBLIC_ORIGIN;
  if ((parsed.pathname && parsed.pathname !== '/') || parsed.search || parsed.hash) return CANONICAL_PUBLIC_ORIGIN;
  const hostname = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  if (isInternalHostname(hostname) || !isAllowedPublicHost(hostname)) return CANONICAL_PUBLIC_ORIGIN;
  if (parsed.port && INTERNAL_DEV_PORTS.has(parsed.port)) return CANONICAL_PUBLIC_ORIGIN;
  return `https://${hostname}`;
}

function usablePublicHost(raw: string | undefined): { hostname: string } | null {
  const parsed = parseHostHeader(raw);
  if (!parsed) return null;
  const hostname = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  if (isInternalHostname(hostname) || !isAllowedPublicHost(hostname)) return null;
  if (parsed.port && INTERNAL_DEV_PORTS.has(parsed.port)) return null;
  return { hostname };
}

/**
 * Resolve the origin that agents and directories can actually reach.
 * Never returns 127.0.0.1, localhost, or a development port.
 * Forwarded host/proto are consulted only when the connecting proxy is trusted.
 * An internal or non-allowlisted forwarded host is skipped so it cannot hide
 * a valid Host header or leak into the payment challenge.
 */
export function resolvePublicOrigin(req?: PublicOriginRequest | null): string {
  if (!req) return CANONICAL_PUBLIC_ORIGIN;

  const trusted = requestTrustsForwardedHeaders(req);
  const candidates: Array<string | undefined> = [];
  if (trusted) candidates.push(headerFirst(req, 'x-forwarded-host'));
  candidates.push(headerFirst(req, 'host'));

  let chosen: { hostname: string } | null = null;
  for (const candidate of candidates) {
    const usable = usablePublicHost(candidate);
    if (usable) {
      chosen = usable;
      break;
    }
  }
  if (!chosen) return CANONICAL_PUBLIC_ORIGIN;

  if (trusted) {
    const proto = (headerFirst(req, 'x-forwarded-proto') || req.protocol || '').split(',')[0].trim().toLowerCase();
    if (proto && proto !== 'http' && proto !== 'https') return CANONICAL_PUBLIC_ORIGIN;
  }

  return `https://${chosen.hostname}`;
}

export function requestResourcePath(
  req: { originalUrl?: string; url?: string } | null | undefined,
  fallback = '/'
): string {
  const safeFallback = fallback.startsWith('/') && !fallback.startsWith('//') ? fallback : '/';
  const raw = req?.originalUrl || req?.url || safeFallback;
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//')) return safeFallback;
  return raw;
}

export function resolvePublicResourceUrl(
  req: PublicOriginRequest | null | undefined,
  resourcePath: string
): string {
  const origin = resolvePublicOrigin(req);
  const path = resourcePath.startsWith('/') && !resourcePath.startsWith('//') ? resourcePath : `/${resourcePath}`;
  return `${origin}${path}`;
}
