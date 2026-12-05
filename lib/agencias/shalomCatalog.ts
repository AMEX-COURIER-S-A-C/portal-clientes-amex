import shalomSnapshotJson from '@/lib/data/shalomAgenciesSnapshot.json';

export interface ShalomAgency {
  terId: number;
  name: string;
  department: string;
  province: string;
  district: string;
  address: string;
  schedule?: string;
  category?: string;
  receiveLimit?: string;
  lat?: number;
  lng?: number;
  groundService: boolean;
  airService: boolean;
}

export interface ShalomUbigeoOption {
  name: string;
  count: number;
}

export interface ShalomUbigeoFacets {
  departments: ShalomUbigeoOption[];
  provinces: ShalomUbigeoOption[];
  districts: ShalomUbigeoOption[];
}

const SHALOM_PUBLIC_AGENCIES_URLS = [
  'https://shalom-api.lat/api/agencies',
  'https://api.shalom-api.lat/public/agencies',
] as const;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas

// Respaldo offline completo (507 agencias verificadas en todo el Perú) si la API remota no responde
const FALLBACK_AGENCIES: ShalomAgency[] = shalomSnapshotJson as ShalomAgency[];

let memoryCache: { agencies: ShalomAgency[]; expiresAt: number } | null = null;
let inFlightAgencies: Promise<{ agencies: ShalomAgency[]; isFallback: boolean }> | null = null;

function normalizeSearchText(s: string): string {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function extractAgencyDisplayName(raw: Record<string, unknown>): string {
  const preferred = String(raw.lugar_over ?? raw.lugar ?? '').trim();
  if (preferred) return preferred;

  const fullPath = String(raw.nombre ?? raw.ter_nombre ?? '').trim();
  if (fullPath.includes('/')) {
    const lastPart = fullPath
      .split('/')
      .map((part) => part.trim())
      .filter(Boolean)
      .pop();
    if (lastPart) return lastPart;
  }
  if (fullPath) return fullPath;

  return String(raw.zona ?? raw.ter_zona ?? '').trim();
}

function mapRawAgency(raw: Record<string, unknown>): ShalomAgency | null {
  const terId = Number(raw.ter_id ?? raw.id);
  if (!Number.isFinite(terId) || terId <= 0) return null;

  const destinoRaw = raw.destino ?? 0;
  const canReceive = destinoRaw === 1 || destinoRaw === true || destinoRaw === '1';
  if (!canReceive) return null;

  const categoryRaw = String(raw.ter_categoria ?? '').trim();
  if (/solo\s+env/i.test(categoryRaw)) return null;

  const name = extractAgencyDisplayName(raw);
  if (!name || /prueba|por\s+definir/i.test(name)) return null;

  const department = String(raw.departamento ?? raw.ter_departamento ?? raw.dep ?? '').trim();
  if (!department) return null;

  const province = String(raw.provincia ?? raw.ter_provincia ?? raw.prov ?? '').trim();
  const district = String(raw.distrito ?? raw.ter_distrito ?? raw.dist ?? raw.zona ?? '').trim();
  const address = String(raw.ter_direccion ?? raw.direccion ?? '').trim();
  const receiveLimit = String(raw.ter_categoria_recibe ?? '').trim() || undefined;

  const webLines = Array.isArray(raw.horario_atencion_web_lines)
    ? raw.horario_atencion_web_lines.map((line) => String(line ?? '').trim()).filter(Boolean)
    : [];
  const schedule =
    webLines.length > 0 ? webLines[0] : String(raw.hora_atencion ?? '').trim() || undefined;

  const latNum = Number(raw.latitud);
  const lngNum = Number(raw.longitud);
  const lat = Number.isFinite(latNum) && latNum !== 0 ? latNum : undefined;
  const lng = Number.isFinite(lngNum) && lngNum !== 0 ? lngNum : undefined;

  const airportRaw = raw.ter_has_airport ?? 0;
  const airService = airportRaw === 1 || airportRaw === true || airportRaw === '1';

  return {
    terId,
    name,
    department: department || 'PERÚ',
    province: province || department || '',
    district: district || '',
    address: address || `${district || province}, ${department}`.replace(/^,\s*/, ''),
    schedule,
    category: categoryRaw || undefined,
    receiveLimit,
    lat,
    lng,
    groundService: true,
    airService,
  };
}

async function fetchPublicAgenciesCatalog(): Promise<{
  agencies: ShalomAgency[];
  isFallback: boolean;
}> {
  if (memoryCache && memoryCache.expiresAt > Date.now() && memoryCache.agencies.length > 0) {
    return { agencies: memoryCache.agencies, isFallback: false };
  }

  if (inFlightAgencies) {
    return inFlightAgencies;
  }

  inFlightAgencies = (async () => {
    for (const url of SHALOM_PUBLIC_AGENCIES_URLS) {
      try {
        const res = await fetch(url, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(8000),
          cache: 'no-store',
        });
        if (!res.ok) {
          throw new Error(`Shalom public agencies HTTP ${res.status} (${url})`);
        }
        const json = (await res.json()) as { data?: unknown[] };
        const rawList = Array.isArray(json?.data) ? json.data : [];
        const mapped = rawList
          .map((item) =>
            item && typeof item === 'object' ? mapRawAgency(item as Record<string, unknown>) : null
          )
          .filter((x): x is ShalomAgency => x !== null);

        if (mapped.length > 0) {
          memoryCache = {
            agencies: mapped,
            expiresAt: Date.now() + CACHE_TTL_MS,
          };
          return { agencies: mapped, isFallback: false };
        }
      } catch (err) {
        console.warn(
          '[shalomCatalog] No se pudo obtener catálogo público de agencias desde endpoint, probando respaldo:',
          err instanceof Error ? err.message : err
        );
      }
    }

    return { agencies: FALLBACK_AGENCIES, isFallback: true };
  })().finally(() => {
    inFlightAgencies = null;
  });

  return inFlightAgencies;
}

function tokenizeWords(text: string): string[] {
  return normalizeSearchText(text)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function getAgencySizeRank(category?: string): number {
  const c = normalizeSearchText(category || '');
  if (c.includes('grande')) return 5;
  if (c.includes('mediana')) return 4;
  if (c.includes('pequena')) return 3;
  if (c.includes('micro')) return 2;
  if (c.includes('mini')) return 1;
  return 0;
}

function scoreAgencyQuery(agency: ShalomAgency, tokens: string[]): number {
  const depNorm = normalizeSearchText(agency.department);
  const provNorm = normalizeSearchText(agency.province);
  const distNorm = normalizeSearchText(agency.district);
  const nameNorm = normalizeSearchText(agency.name);

  const depWords = tokenizeWords(agency.department);
  const geoWords = [...tokenizeWords(agency.province), ...tokenizeWords(agency.district)];
  const nameWords = tokenizeWords(agency.name);
  const addrWords = tokenizeWords(agency.address);

  let totalScore = 0;

  for (const t of tokens) {
    let tokenScore = 0;

    if (depNorm === t || depWords.includes(t)) {
      tokenScore = 120;
    } else if (provNorm === t || distNorm === t || geoWords.includes(t)) {
      tokenScore = 95;
    } else if (nameWords.includes(t)) {
      tokenScore = 75;
    } else if (depWords.some((w) => w.startsWith(t))) {
      tokenScore = 70;
    } else if (geoWords.some((w) => w.startsWith(t))) {
      tokenScore = 60;
    } else if (nameWords.some((w) => w.startsWith(t))) {
      tokenScore = 45;
    } else if (addrWords.some((w) => w.startsWith(t))) {
      tokenScore = 20;
    } else if (
      t.length >= 4 &&
      (nameNorm.includes(t) || provNorm.includes(t) || distNorm.includes(t))
    ) {
      tokenScore = 12;
    }

    if (tokenScore === 0) return 0;
    totalScore += tokenScore;
  }

  return totalScore;
}

function aggregateUbigeoCounts(values: string[]): ShalomUbigeoOption[] {
  const map = new Map<string, { name: string; count: number }>();
  for (const raw of values) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = normalizeSearchText(trimmed);
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(key, { name: trimmed, count: 1 });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

export async function searchShalomAgencies(params: {
  q?: string;
  department?: string;
  province?: string;
  district?: string;
  airOnly?: boolean;
  limit?: number;
}): Promise<{
  agencies: ShalomAgency[];
  totalMatched: number;
  totalCatalog: number;
  facets: ShalomUbigeoFacets;
  isFallback: boolean;
}> {
  const { agencies, isFallback } = await fetchPublicAgenciesCatalog();
  const query = normalizeSearchText(params.q || '');
  const depFilter = normalizeSearchText(params.department || '');
  const provFilter = normalizeSearchText(params.province || '');
  const distFilter = normalizeSearchText(params.district || '');
  const limit = Math.min(Math.max(1, params.limit ?? 25), 250);

  const baseCatalog = params.airOnly ? agencies.filter((a) => a.airService) : agencies;
  const departments = aggregateUbigeoCounts(baseCatalog.map((a) => a.department));

  const afterDep = depFilter
    ? baseCatalog.filter((a) => normalizeSearchText(a.department) === depFilter)
    : baseCatalog;

  const provinces = depFilter ? aggregateUbigeoCounts(afterDep.map((a) => a.province)) : [];

  const afterProv =
    depFilter && provFilter
      ? afterDep.filter((a) => normalizeSearchText(a.province) === provFilter)
      : afterDep;

  const districts =
    depFilter && provFilter ? aggregateUbigeoCounts(afterProv.map((a) => a.district)) : [];

  const filtered =
    depFilter && provFilter && distFilter
      ? afterProv.filter((a) => normalizeSearchText(a.district) === distFilter)
      : afterProv;

  const facets: ShalomUbigeoFacets = {
    departments,
    provinces,
    districts,
  };

  if (query) {
    const tokens = tokenizeWords(query);
    if (tokens.length > 0) {
      const scored = filtered
        .map((agency) => ({
          agency,
          score: scoreAgencyQuery(agency, tokens),
        }))
        .filter((entry) => entry.score > 0);

      scored.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        const sizeDiff =
          getAgencySizeRank(b.agency.category) - getAgencySizeRank(a.agency.category);
        if (sizeDiff !== 0) return sizeDiff;
        if (a.agency.airService !== b.agency.airService) {
          return a.agency.airService ? -1 : 1;
        }
        return a.agency.name.localeCompare(b.agency.name, 'es');
      });

      return {
        agencies: scored.slice(0, limit).map((e) => e.agency),
        totalMatched: scored.length,
        totalCatalog: agencies.length,
        facets,
        isFallback,
      };
    }
  }

  const defaultSorted = [...filtered].sort((a, b) => {
    const sizeDiff = getAgencySizeRank(b.category) - getAgencySizeRank(a.category);
    if (sizeDiff !== 0) return sizeDiff;
    const depDiff = a.department.localeCompare(b.department, 'es');
    if (depDiff !== 0) return depDiff;
    const distDiff = a.district.localeCompare(b.district, 'es');
    if (distDiff !== 0) return distDiff;
    return a.name.localeCompare(b.name, 'es');
  });

  return {
    agencies: defaultSorted.slice(0, limit),
    totalMatched: defaultSorted.length,
    totalCatalog: agencies.length,
    facets,
    isFallback,
  };
}
