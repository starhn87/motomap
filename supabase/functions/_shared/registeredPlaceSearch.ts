import MiniSearch from 'minisearch';
import {
  canCorrectPlaceTypo, compactPlaceSearch, hangulInitials, isLocalPlaceSearch, onePlaceNameEdit,
  PLACE_SEARCH_LIMIT, PLACE_SEARCH_RADIUS_M, placeNameForms, placeSearchRegions, readPlaceSearchIntent,
  placeSearchSynonyms,
} from './placeSearchIntent.ts';

interface Point { latitude: number; longitude: number }
interface SearchInput { query: string; near?: Point; nearOnly?: boolean }
interface CatalogPlace extends Point {
  id: string;
  name: string;
  category: string;
  address: string;
  tags?: string[] | null;
  parking_info?: string | null;
  approved: boolean;
}
interface SearchDependencies {
  supabaseUrl: string;
  supabaseKey: string;
  fetch: typeof fetch;
  limit: (req: Request) => Promise<Response | null>;
}
const headers = {
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const pageSize = 500;
const catalogLimit = 5000;
const categoryLabels: Readonly<Record<string, string>> = {
  repair_shop: '바이크사 정비 수리 정비소', car_wash: '세차', camping: '캠핑',
  viewpoint: '뷰포인트 전망', gear_shop: '용품점',
};

function distanceM(a: Point, b: Point): number {
  const toRadian = Math.PI / 180;
  const dy = (a.latitude - b.latitude) * toRadian;
  const dx = (a.longitude - b.longitude) * toRadian;
  const chord = Math.sin(dy / 2) ** 2 + Math.cos(a.latitude * toRadian) * Math.cos(b.latitude * toRadian) * Math.sin(dx / 2) ** 2;
  return 12_742_000 * Math.asin(Math.sqrt(Math.min(chord, 1)));
}

function validPoint(point: Point | undefined): point is Point {
  return !!point && Number.isFinite(point.latitude) && Number.isFinite(point.longitude) &&
    Math.abs(point.latitude) <= 90 && Math.abs(point.longitude) <= 180;
}

function placeDocument(place: CatalogPlace) {
  const forms = placeNameForms(place.name);
  const spellings = [...new Set([...forms, compactPlaceSearch(place.name).replace(/^카페|카페$/g, ''),
    ...place.name.split(/\s+/).map(compactPlaceSearch)])].filter(canCorrectPlaceTypo);
  const labels = [place.name, ...(place.tags ?? []), place.parking_info ?? '', categoryLabels[place.category] ?? ''].map(compactPlaceSearch);
  const aliases = Object.entries(placeSearchSynonyms)
    .filter(([, terms]) => terms.some(term => labels.some(label => label.includes(term)))).map(([alias]) => alias);
  return { ...place, forms, spellings, aliases, initials: hangulInitials(place.name), regions: placeSearchRegions(place.address),
    parking: /(?:주차 공간|전용 주차장|주차 가능|주차장 이용)/.test(place.parking_info ?? '') &&
      !/(?:주차 불가|주차장 없음|불가능)/.test(place.parking_info ?? '') };
}

type Document = ReturnType<typeof placeDocument>;
function createIndex(rows: CatalogPlace[], revision: string) {
  const documents = rows.map(placeDocument);
  const engine = new MiniSearch<Document>({
    fields: ['name', 'tags', 'address', 'spellings', 'aliases'],
    extractField: (document, key) => {
      const value = document[key as keyof Document];
      return Array.isArray(value) ? value.join(' ') : value;
    },
    searchOptions: { boost: { name: 6, tags: 4, spellings: 5, address: 1 }, combineWith: 'AND', prefix: true },
  });
  engine.addAll(documents);
  return { revision, documents, engine, regions: new Set(documents.flatMap(place => place.regions)) };
}

function rankPlaces(index: ReturnType<typeof createIndex>, input: SearchInput) {
  const intent = readPlaceSearchIntent(input.query, index.regions);
  const near = input.near;
  if (!near && (intent.nearby || input.nearOnly)) return [];
  const term = intent.keywords.join(' ');
  const initials = /^[ㄱ-ㅎ]{2,}$/.test(term);
  const exact = compactPlaceSearch(input.query);
  const matching = index.documents.filter(place => (!intent.category || place.category === intent.category) &&
    (!intent.parking || place.parking) && intent.regions.every(region => place.regions.includes(region)));
  const nearby = near ? matching.map(place => ({ place, meters: distanceM(near, place) }))
    .filter(entry => entry.meters <= PLACE_SEARCH_RADIUS_M).sort((a, b) => a.meters - b.meters).map(entry => entry.place) : [];
  const scoped = new Set(matching.map(place => place.id));
  const nearbyIds = new Set(nearby.map(place => place.id));
  const localOnly = Boolean(near && (input.nearOnly || isLocalPlaceSearch(intent)));
  const rank = (ids: string[]) => {
    const unique = [...new Set(ids)];
    const local = unique.filter(id => nearbyIds.has(id));
    return (local.length || localOnly ? local : unique).slice(0, PLACE_SEARCH_LIMIT);
  };
  const distanceOrder = localOnly || nearby.length ? nearby : matching;
  if (!term) return distanceOrder.slice(0, PLACE_SEARCH_LIMIT).map(place => place.id);
  if (initials) return rank([...nearby, ...matching]
    .filter(place => place.initials === term).map(place => place.id));

  const exactIds = matching.filter(place => place.forms.includes(exact)).map(place => place.id);
  const hits = index.engine.search(term, { filter: result => scoped.has(result.id) }).map(hit => String(hit.id));
  // 색인은 낱말의 앞부분만 맞춘다. 붙여 쓴 상호("카페NSW")의 뒷부분만 쳐도 찾도록 이름 전체에서 한 번 더 본다.
  const words = intent.keywords.map(compactPlaceSearch);
  const containing = words.every(word => word.length >= 2)
    ? [...nearby, ...matching].filter(place => words.every(word => compactPlaceSearch(place.name).includes(word))).map(place => place.id) : [];
  const ranked = rank([...exactIds, ...hits]);
  if (ranked.length) {
    // 앞부분이 맞은 결과의 순서와 범위(주변 또는 전국)는 그대로 두고 뒤에만 더한다.
    const local = nearbyIds.has(ranked[0]);
    return [...new Set([...ranked, ...containing.filter(id => !local || nearbyIds.has(id))])].slice(0, PLACE_SEARCH_LIMIT);
  }
  const contained = rank(containing);
  if (contained.length) return contained;
  const spelling = compactPlaceSearch(term);
  if (!canCorrectPlaceTypo(spelling)) return [];
  // 짧은 한글 상호의 한 글자 교체·삽입·삭제와 인접 글자 뒤바뀜만 허용한다.
  return rank(matching.filter(place => place.spellings.some(form => onePlaceNameEdit(spelling, form))).map(place => place.id));
}

function createCatalogSearch(deps: Omit<SearchDependencies, 'limit'>) {
  const api = (name: string) => new URL(`/rest/v1/rpc/${name}`, deps.supabaseUrl);
  const supabaseHeaders = { apikey: deps.supabaseKey };
  async function get<T>(url: URL, signal: AbortSignal): Promise<T> {
    const response = await deps.fetch(url, { headers: supabaseHeaders, signal });
    if (!response.ok) throw new Error('catalog_unavailable');
    return await response.json() as T;
  }
  async function getRevision(signal: AbortSignal) {
    const revision = await get<string | number>(api('get_place_catalog_revision'), signal);
    if (!/^\d+$/.test(String(revision))) throw new Error('catalog_unavailable');
    return String(revision);
  }
  let index: ReturnType<typeof createIndex> | undefined;
  let inflight: { revision: string; promise: ReturnType<typeof load> } | undefined;

  async function load(revision: string) {
    const signal = AbortSignal.timeout(2000);
    const url = api('all_places');
    url.searchParams.set('select', 'id,name,category,address,tags,parking_info,latitude,longitude,approved');
    url.searchParams.set('order', 'id.asc');
    url.searchParams.set('limit', String(pageSize));
    const rows: CatalogPlace[] = [];
    while (rows.length < catalogLimit) {
      url.searchParams.set('offset', String(rows.length));
      const page = await get<CatalogPlace[]>(url, signal);
      if (!Array.isArray(page) || page.some(row => !uuid.test(row.id) || !validPoint(row) || row.approved !== true)) {
        throw new Error('catalog_incomplete');
      }
      rows.push(...page);
      if (page.length < pageSize) {
        if (await getRevision(signal) !== revision) throw new Error('catalog_changed');
        return createIndex(rows, revision);
      }
    }
    throw new Error('catalog_too_large');
  }

  return async (input: SearchInput, signal: AbortSignal) => {
    const revision = await getRevision(signal);
    let current = index;
    if (index?.revision !== revision) {
      if (inflight?.revision !== revision) {
        const next = { revision, promise: load(revision) };
        inflight = next;
        void next.promise.then(loaded => { if (inflight === next) index = loaded; }, () => {})
          .finally(() => { if (inflight === next) inflight = undefined; });
      }
      // 한 검색 요청이 취소돼도 같은 색인을 기다리는 다른 요청을 취소하지 않는다.
      current = await inflight.promise;
    }
    signal.throwIfAborted();
    if (!current || current.revision !== revision) throw new Error('catalog_changed');
    const ids = rankPlaces(current, input);
    if (!ids.length) {
      if (await getRevision(signal) !== current.revision) throw new Error('catalog_changed');
      return [];
    }
    const url = api('all_places');
    url.searchParams.set('id', `in.(${ids.join(',')})`);
    const [rows, currentRevision] = await Promise.all([get<CatalogPlace[]>(url, signal), getRevision(signal)]);
    if (currentRevision !== current.revision) throw new Error('catalog_changed');
    const actual = new Map(rows.filter(row => row.approved === true).map(row => [row.id, row]));
    return ids.flatMap(id => {
      const row = actual.get(id);
      return row ? [row] : [];
    });
  };
}

export function createRegisteredPlaceSearchHandler(deps: SearchDependencies) {
  const search = createCatalogSearch(deps);
  return async (req: Request): Promise<Response> => {
    const json = (body: unknown, status = 200) => Response.json(body, { status, headers });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (req.method !== 'POST') return json({ kind: 'invalid_request' }, 405);
    let input: SearchInput;
    try {
      const reader = req.body?.getReader();
      if (!reader) return json({ kind: 'invalid_request' }, 400);
      let bytes = 0;
      let text = '';
      const decoder = new TextDecoder('utf-8', { fatal: true });
      for (let part = await reader.read(); !part.done; part = await reader.read()) {
        bytes += part.value.byteLength;
        if (bytes > 2048) { await reader.cancel(); return json({ kind: 'invalid_request' }, 413); }
        text += decoder.decode(part.value, { stream: true });
      }
      const body = JSON.parse(text + decoder.decode()) as SearchInput;
      const query = typeof body?.query === 'string' ? body.query.trim().normalize('NFC') : '';
      if (query.length < 2 || query.length > 150 || [...query].some(ch => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127) ||
        (body.near != null && !validPoint(body.near)) ||
        (body.nearOnly != null && typeof body.nearOnly !== 'boolean')) return json({ kind: 'invalid_request' }, 400);
      input = { query, near: body.near, nearOnly: body.nearOnly };
    } catch {
      return json({ kind: 'invalid_request' }, 400);
    }
    try {
      const limited = await deps.limit(req);
      if (limited) return new Response(limited.body, { status: limited.status, headers });
      const signal = AbortSignal.any([req.signal, AbortSignal.timeout(2500)]);
      return json({ places: await search(input, signal) });
    } catch {
      return json({ kind: 'temporary' }, 503);
    }
  };
}
