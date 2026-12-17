// Czytanie encji wprost z Supabase (PostgREST) — tryb dla statycznego buildu:
// VITE_EXM_ENTITY_BACKEND=supabase + VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY w .env.local.
//
// Rekordy trzymamy 1:1 w kolumnie jsonb `data` (patrz: kopiowanie w migracji), więc odczyt
// zwraca dokładnie ten sam kształt, co Base44. Goście widzą wyłącznie dane publiczne —
// polityki w bazie (exm_read_public) odwzorowują reguły odczytu z Base44. Zapisy, aggregate
// i operacje dla zalogowanych zostają na Base44 do czasu migracji logowania.

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
export const ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const hasSupabase = Boolean(SUPABASE_URL && ANON_KEY);

const PAGE = 500;

const headers = () => ({ apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` });

// Wartości w porównaniach prostych idzą bez cudzysłowów (zweryfikowane na PostgREST),
// w listach in./not.in. — w cudzysłowach, żeby przecinki i nawiasy nie zepsuły zapytania.
const val = (v) => encodeURIComponent(String(v));
const inVal = (v) => `"${String(v).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
const col = (f) => `data->>${encodeURIComponent(f)}`;

const OP_MAP = { $ne: "neq", $gt: "gt", $gte: "gte", $lt: "lt", $lte: "lte" };

function atom(field, cond) {
  if (cond === null) return `${col(field)}=is.null`;
  if (cond === true || cond === false) return `${col(field)}=eq.${cond}`;
  if (typeof cond !== "object" || Array.isArray(cond)) {
    return Array.isArray(cond) ? `${col(field)}=in.(${cond.map(inVal).join(",")})` : `${col(field)}=eq.${val(cond)}`;
  }
  const [op, v] = Object.entries(cond)[0];
  if (op === "$in" || op === "$nin") {
    const list = Array.isArray(v) ? v : [v];
    return `${col(field)}=${op === "$in" ? "in" : "not.in"}.(${list.map(inVal).join(",")})`;
  }
  if (op === "$exists") return `${col(field)}=is.${v ? "not.null" : "null"}`;
  if (op === "$regex") return `${col(field)}=like.*${encodeURIComponent(String(v))}*`;
  if (op in OP_MAP) return `${col(field)}=${OP_MAP[op]}.${val(v)}`;
  throw new Error(`Nieobsługiwany operator filtra: ${op}`);
}

function conditions(query) {
  const parts = [];
  for (const [field, cond] of Object.entries(query || {})) {
    if (field === "$or" || field === "$and") {
      const sep = field === "$or" ? "or" : "and";
      parts.push(`${sep}=(${(cond || []).map((sub) => {
        const [f, c] = Object.entries(sub)[0];
        return atom(f, c).replace("=", ".");
      }).join(",")})`);
    } else {
      parts.push(atom(field, cond));
    }
  }
  return parts;
}

// Porównanie wartości pola: liczby (także zapisane tekstem) numerycznie, reszta tekstowo po polsku; puste na końcu.
function cmpValues(x, y) {
  const empty = (v) => v === null || v === undefined || v === "";
  if (empty(x) && empty(y)) return 0;
  if (empty(x)) return 1;
  if (empty(y)) return -1;
  const nx = Number(x), ny = Number(y);
  if (!isNaN(nx) && !isNaN(ny) && String(x).trim() !== "" && String(y).trim() !== "") return nx - ny;
  return String(x).localeCompare(String(y), "pl");
}

function orderExpr(sort) {
  // "-created_date" → malejąco po kolumnie systemowej; pole danych → data->>pole
  const dir = String(sort).startsWith("-") ? "desc" : "asc";
  const field = String(sort).replace(/^-/, "");
  const built = ["created_date", "updated_date"].includes(field);
  return `${built ? field : encodeURIComponent("data->>" + field)}.${dir}`;
}

// Starsze przeglądarki TV obsługują fetch, ale nie mają AbortSignal.timeout.
async function fetchWithTimeout(url, options, read) {
  if (typeof AbortController !== "function") return read(await fetch(url, options));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    return await read(await fetch(url, { ...options, signal: controller.signal }));
  } finally {
    clearTimeout(timer);
  }
}

async function fetchRows(table, qs) {
  const rows = await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/${table}?${qs}`, { headers: headers() }, async (res) => {
    if (!res.ok) throw new Error(`Supabase ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return res.json();
  });
  // Pełny kształt rekordu jak w aplikacji: pola we wnętrzu `data` + pola systemowe z kolumn.
  const row2rec = (r) => ({ ...(r.data || {}), id: r.id, created_date: r.created_date, updated_date: r.updated_date, created_by_id: r.created_by_id });
  return rows.map(row2rec);
}

export function supabaseEntityOps(entityName) {
  const table = "exm_" + entityName.toLowerCase();

  // Metody wołane także bez obiektu (const op = ops[prop]; op(...)) — odwołania przez `ops`, nie `this`.
  const ops = {
    async get(id) {
      const rows = await fetchRows(table, `id=eq.${val(id)}&limit=1`);
      return rows[0] || null;
    },

    // Bez options → tablica rekordów (jak Base44); z options → strona {items, next_cursor, has_more}.
    // Podpis pozycyjny Base44 filter(query, sort, limit) → tablica, posortowana i przycięta jak w Base44.
    async filter(query = {}, options, limitArg) {
      if (typeof options === "string" || (options == null && limitArg !== undefined)) {
        const page = await ops.filter(query, { sort: options || undefined, limit: Number(limitArg) || 2000 });
        return page.items;
      }
      const parts = conditions(query);
      const sort = options?.sort ? `&order=${orderExpr(options.sort)}` : "";
      if (!options || (!options.limit && !options.cursor && !options.sort)) {
        return fetchRows(table, parts.join("&") || "select=*");
      }
      const offset = Number(options.cursor ?? 0) || 0;
      const limit = Math.max(1, Math.min(Number(options.limit) || 50, 2000));
      // Sortowanie po polu danych (np. „kolejnosc”): baza porównuje je jako tekst („10” przed „2”),
      // więc pobieramy pasujące wiersze i sortujemy tu — liczby jak liczby (27.11.2026). Kolekcje publiczne są małe.
      const field = options?.sort ? String(options.sort).replace(/^-/, "") : "";
      if (field && !["created_date", "updated_date"].includes(field)) {
        const all = await fetchRows(table, `${parts.join("&") || "select=*"}&limit=2000`);
        const dir = String(options.sort).startsWith("-") ? -1 : 1;
        const sorted = [...all].sort((a, b) => dir * cmpValues(a?.[field], b?.[field]));
        const page = sorted.slice(offset, offset + limit);
        const more = sorted.length > offset + limit;
        return { items: page, next_cursor: more ? String(offset + limit) : null, has_more: more };
      }
      const qs = `${parts.join("&")}${sort}&limit=${limit + 1}&offset=${offset}`;
      const rows = await fetchRows(table, qs);
      const has_more = rows.length > limit;
      return { items: has_more ? rows.slice(0, limit) : rows, next_cursor: has_more ? String(offset + limit) : null, has_more };
    },

    // list(sort, limit) jak w Base44 → tablica; list({sort, limit, distinct}) → strona / wartości.
    async list(a, b) {
      if (!a || typeof a !== "object") return ops.filter({}, a || undefined, b);
      const options = a;
      // list({distinct: 'pole'}) → {items: wartości} — jak w Base44.
      if (options.distinct) {
        const rows = await fetchRows(table, `select=v:${encodeURIComponent(`data->>${options.distinct}`)}&limit=2000`);
        return { items: [...new Set(rows.map((r) => r.v).filter((v) => v !== null && v !== undefined)) ] };
      }
      return ops.filter({}, options);
    },

    async count(query = {}) {
      const parts = conditions(query);
      return fetchWithTimeout(`${SUPABASE_URL}/rest/v1/${table}?${parts.join("&") || "select=id"}&limit=0`, {
        method: "HEAD",
        headers: { ...headers(), Prefer: "count=exact" },
      }, (res) => {
        if (!res.ok) throw new Error(`Supabase ${res.status}`);
        const range = res.headers.get("Content-Range") || "/0";
        return Number(range.split("/")[1]) || 0;
      });
    },
  };
  return ops;
}