/**
 * Limitador de tasa (Rate Limiter) en memoria con ventana fija/deslizante acotada.
 *
 * Diseñado sin dependencias externas para proteger rutas públicas y de autenticación
 * contra ataques de fuerza bruta, abuso de correos y denegación de servicio básica.
 * Incluye poda periódica y tope de entradas para prevenir crecimiento ilimitado de RAM.
 */

export interface RateLimitRule {
  /** Identificador lógico del bucket (ej. 'auth:login:ip'). */
  bucket: string;
  /** Cantidad máxima de solicitudes permitidas dentro de la ventana. */
  limit: number;
  /** Duración de la ventana en milisegundos. */
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

interface BucketEntry {
  timestamps: number[];
  expiresAt: number;
}

export class SlidingWindowRateLimiter {
  private readonly store = new Map<string, BucketEntry>();
  private readonly maxEntries: number;
  private lastPruneAt = 0;

  constructor(maxEntries = 10_000) {
    this.maxEntries = Math.max(100, maxEntries);
  }

  private prune(now: number): void {
    // Evitar barrer todo el Map en cada request si está muy por debajo del tope
    if (this.store.size < this.maxEntries && now - this.lastPruneAt < 60_000) {
      return;
    }
    this.lastPruneAt = now;

    for (const [key, entry] of this.store) {
      if (entry.expiresAt <= now) {
        this.store.delete(key);
      }
    }

    // Si aún supera el tope, desalojar las entradas más antiguas (orden de inserción Map)
    while (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (!oldestKey) break;
      this.store.delete(oldestKey);
    }
  }

  /**
   * Consume 1 intento para una regla y clave dadas.
   */
  consume(rule: RateLimitRule, subjectKey: string, now = Date.now()): RateLimitResult {
    this.prune(now);

    const compositeKey = `${rule.bucket}:${subjectKey}`;
    const windowStart = now - rule.windowMs;
    const existing = this.store.get(compositeKey);
    const activeTimestamps = existing
      ? existing.timestamps.filter((ts) => ts > windowStart)
      : [];

    if (activeTimestamps.length >= rule.limit) {
      const oldestActive = activeTimestamps[0] ?? now;
      const resetAt = oldestActive + rule.windowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));

      this.store.set(compositeKey, {
        timestamps: activeTimestamps,
        expiresAt: resetAt,
      });

      return {
        allowed: false,
        limit: rule.limit,
        remaining: 0,
        resetAt,
        retryAfterSeconds,
      };
    }

    activeTimestamps.push(now);
    const resetAt = (activeTimestamps[0] ?? now) + rule.windowMs;
    this.store.set(compositeKey, {
      timestamps: activeTimestamps,
      expiresAt: now + rule.windowMs,
    });

    return {
      allowed: true,
      limit: rule.limit,
      remaining: Math.max(0, rule.limit - activeTimestamps.length),
      resetAt,
      retryAfterSeconds: 0,
    };
  }

  /**
   * Restablece un bucket específico (por ejemplo, tras un inicio de sesión exitoso).
   */
  reset(bucket: string, subjectKey: string): void {
    this.store.delete(`${bucket}:${subjectKey}`);
  }

  /**
   * Limpia todos los buckets (útil en pruebas unitarias).
   */
  clear(): void {
    this.store.clear();
  }

  get size(): number {
    return this.store.size;
  }
}

/** Instancia compartida por proceso de Node.js / Serverless instance. */
export const portalRateLimiter = new SlidingWindowRateLimiter(10_000);

/**
 * Extrae una IP normalizada del cliente desde las cabeceras estándar de Vercel / proxies.
 */
export function getClientIp(req: Request): string {
  const headers = req.headers;

  const vercelForwarded = headers.get('x-vercel-forwarded-for');
  if (vercelForwarded) {
    const first = vercelForwarded.split(',')[0]?.trim();
    if (first) return sanitizeIp(first);
  }

  const realIp = headers.get('x-real-ip');
  if (realIp?.trim()) {
    return sanitizeIp(realIp.trim());
  }

  const forwardedFor = headers.get('x-forwarded-for');
  if (forwardedFor) {
    const first = forwardedFor.split(',')[0]?.trim();
    if (first) return sanitizeIp(first);
  }

  return 'unknown';
}

function sanitizeIp(raw: string): string {
  return raw.replace(/[^a-fA-F0-9:.,_-]/g, '').slice(0, 64) || 'unknown';
}

/**
 * Construye las cabeceras HTTP estándar de Rate Limiting.
 */
export function buildRateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    'X-RateLimit-Limit': String(result.limit),
    'X-RateLimit-Remaining': String(result.remaining),
    'X-RateLimit-Reset': String(Math.ceil(result.resetAt / 1000)),
  };

  if (!result.allowed) {
    headers['Retry-After'] = String(result.retryAfterSeconds);
  }

  return headers;
}

/**
 * Evalúa múltiples reglas de forma ordenada y retorna el primer rechazo o el resultado más restrictivo.
 */
export function checkRateLimits(
  checks: Array<{ rule: RateLimitRule; key: string }>,
  limiter: SlidingWindowRateLimiter = portalRateLimiter,
  now = Date.now()
): RateLimitResult {
  let mostRestrictive: RateLimitResult | null = null;

  for (const { rule, key } of checks) {
    const res = limiter.consume(rule, key, now);
    if (!res.allowed) {
      return res;
    }
    if (!mostRestrictive || res.remaining < mostRestrictive.remaining) {
      mostRestrictive = res;
    }
  }

  return (
    mostRestrictive ?? {
      allowed: true,
      limit: 1,
      remaining: 1,
      resetAt: now,
      retryAfterSeconds: 0,
    }
  );
}
