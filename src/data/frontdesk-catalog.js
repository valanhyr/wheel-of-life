import { buildPatch, fromForm, rowKey, toForm } from "./frontdesk-form.js";

export const CATEGORIES = [
  { id: "estructura", label: "Estructura", resources: ["areas", "dimensions"] },
  { id: "preguntas", label: "Preguntas", resources: ["questions", "question-options", "question-factors"] },
  { id: "escalas", label: "Escalas y bandas", resources: ["response-scales", "response-scale-options", "score-bands", "thresholds"] },
  { id: "resultados", label: "Resultados", resources: ["area-results", "dimension-results", "factor-results", "perception-results", "patterns"] },
  { id: "contexto", label: "Contexto", resources: ["context-notes", "context-rules"] },
  { id: "guia", label: "Guía y acciones", resources: ["area-guidance", "area-actions", "interpretation-bands", "priority-rules", "animals", "texts"] },
  { id: "finanzas", label: "Finanzas", resources: ["finance-routes", "finance-resources"] },
];

const LABELS = {
  areas: "Áreas", dimensions: "Dimensiones", questions: "Preguntas", "question-options": "Opciones de pregunta",
  "question-factors": "Factores de pregunta", "response-scales": "Escalas de respuesta", "response-scale-options": "Opciones de escala",
  "score-bands": "Bandas de puntuación", thresholds: "Umbrales", "area-results": "Resultados por área",
  "dimension-results": "Resultados por dimensión", "factor-results": "Resultados por factor", "perception-results": "Lecturas de percepción",
  patterns: "Patrones", "context-notes": "Notas de contexto", "context-rules": "Reglas de contexto", "area-guidance": "Guía por área",
  "area-actions": "Acciones por área", "interpretation-bands": "Bandas de interpretación", "priority-rules": "Reglas de prioridad",
  animals: "Animales", texts: "Textos sueltos", "finance-routes": "Rutas de finanzas", "finance-resources": "Recursos de finanzas",
};

export const resourceLabel = (path) => LABELS[path] ?? path;

/** Agrupa los recursos de la API por categoría; los desconocidos van a "Otros". */
export function groupResources(resources) {
  const known = new Set(CATEGORIES.flatMap((c) => c.resources));
  const groups = CATEGORIES.map((category) => ({
    id: category.id,
    label: category.label,
    resources: category.resources.map((path) => resources.find((r) => r.path === path)).filter(Boolean),
  }));
  groups.push({ id: "otros", label: "Otros", resources: resources.filter((r) => !known.has(r.path)) });
  return groups.filter((group) => group.resources.length > 0);
}

const TIERS = ["critica", "mejora", "mantener"];
const truncate = (text, max) => (String(text).length > max ? `${String(text).slice(0, max - 1)}…` : String(text));

/** Opciones de un desplegable si la columna referencia otro recurso; null si es un campo libre. */
export function referenceOptions(column, row, lookups) {
  const list = (path) => lookups?.[path] ?? [];
  switch (column) {
    case "area_id": return list("areas").map((a) => ({ value: a.id, label: `${a.name} (${a.id})` }));
    case "response_scale":
    case "scale_id": return list("response-scales").map((s) => ({ value: s.id, label: s.id }));
    case "band_id": return list("score-bands").map((b) => ({ value: b.id, label: `${b.label} (${b.id})` }));
    case "question_id": return list("questions").map((q) => ({ value: q.id, label: `${q.id} · ${truncate(q.text ?? "", 50)}` }));
    case "tier": return TIERS.map((tier) => ({ value: tier, label: tier }));
    case "dimension": {
      const area = row?.area_id;
      const values = [
        ...list("dimensions").filter((d) => !area || d.area_id === area).map((d) => d.name),
        ...list("questions").filter((q) => q.dimension && (!area || q.area_id === area)).map((q) => q.dimension),
      ];
      return [...new Set(values)].map((value) => ({ value, label: value }));
    }
    default: return null;
  }
}

const fold = (text) => String(text).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function filterRows(path, rows, { query = "", areaId = "", active = "all" } = {}) {
  const needle = fold(query.trim());
  return rows.filter((row) => {
    const area = row.area_id ?? (path === "areas" ? row.id : undefined);
    if (areaId && area !== areaId) return false;
    if (active === "active" && row.active === false) return false;
    if (active === "inactive" && row.active !== false) return false;
    if (!needle) return true;
    return Object.values(row).some((value) => value !== null && typeof value !== "boolean" && fold(typeof value === "object" ? JSON.stringify(value) : value).includes(needle));
  });
}

export const keyId = (resource, row) => JSON.stringify(rowKey(resource, row));
export const pendingCount = (pending) => Object.keys(pending).length;

const sameValue = (col, raw, original) => (col.kind === "bool" ? Boolean(raw) === Boolean(original) : String(raw) === String(toForm(col, original)));

/** Registra la edición de una celda; si vuelve al valor original deja de estar pendiente. */
export function setCell(pending, resource, row, col, raw) {
  const id = keyId(resource, row);
  const fields = { ...(pending[id]?.fields ?? {}) };
  if (sameValue(col, raw, row[col.name])) delete fields[col.name]; else fields[col.name] = raw;
  const next = { ...pending };
  if (Object.keys(fields).length === 0) delete next[id]; else next[id] = { key: rowKey(resource, row), fields };
  return next;
}

/** Convierte los cambios pendientes en la lista de cambios de la API. */
export function buildBulkFromPending(resource, rows, pending) {
  const changes = [];
  for (const [id, entry] of Object.entries(pending)) {
    const row = rows.find((r) => keyId(resource, r) === id);
    if (!row) continue;
    const built = buildPatch(resource, row, entry.fields);
    if (!built.ok) return { ok: false, error: `${entry.key.join(" / ")}: ${built.error}` };
    if (Object.keys(built.values).length > 0) changes.push({ key: entry.key, values: built.values });
  }
  return { ok: true, changes };
}

/** Asigna el mismo valor a una columna de todas las filas seleccionadas. */
export function bulkAssign(resource, rows, selectedIds, columnName, raw) {
  if (selectedIds.length === 0) return { ok: false, error: "Selecciona al menos una fila" };
  const col = resource.columns.find((c) => c.name === columnName);
  if (!col) return { ok: false, error: "Elige una columna editable" };
  const parsed = fromForm(col, raw);
  if (!parsed.ok) return parsed;
  const changes = rows
    .filter((row) => selectedIds.includes(keyId(resource, row)))
    .filter((row) => JSON.stringify(row[columnName] ?? null) !== JSON.stringify(parsed.value))
    .map((row) => ({ key: rowKey(resource, row), values: { [columnName]: parsed.value } }));
  return { ok: true, changes };
}

const collator = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
const isEmpty = (value) => value === null || value === undefined || value === "";

function compareValues(a, b) {
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b);
  const text = (value) => (typeof value === "object" ? JSON.stringify(value) : String(value));
  return collator.compare(text(a), text(b));
}

/** Ordena sin modificar el original; los valores vacíos quedan siempre al final y el orden es estable. */
export function sortRows(rows, sort) {
  if (!sort?.column) return rows;
  const direction = sort.dir === "desc" ? -1 : 1;
  return rows
    .map((row, index) => ({ row, index }))
    .sort((x, y) => {
      const a = x.row[sort.column];
      const b = y.row[sort.column];
      if (isEmpty(a) || isEmpty(b)) return isEmpty(a) && isEmpty(b) ? x.index - y.index : isEmpty(a) ? 1 : -1;
      return compareValues(a, b) * direction || x.index - y.index;
    })
    .map((entry) => entry.row);
}

/** Ascendente, descendente y sin orden al pulsar varias veces la misma cabecera. */
export function toggleSort(sort, column) {
  if (sort?.column !== column) return { column, dir: "asc" };
  return sort.dir === "asc" ? { column, dir: "desc" } : null;
}

/** Columnas que se muestran; las claves identifican la fila y no se pueden ocultar. */
export function visibleColumns(resource, hidden = []) {
  return [...resource.keys, ...resource.columns].filter((c) => resource.keys.includes(c) || !hidden.includes(c.name));
}

const PREFS_KEY = "wol-frontdesk-columns";

export function readColumnPrefs(storage) {
  try {
    const data = JSON.parse(storage?.getItem(PREFS_KEY) ?? "{}");
    const prefs = {};
    if (data && typeof data === "object" && !Array.isArray(data)) {
      for (const [path, names] of Object.entries(data)) {
        const valid = Array.isArray(names) ? names.filter((name) => typeof name === "string") : [];
        if (valid.length > 0) prefs[path] = valid;
      }
    }
    return prefs;
  } catch {
    return {};
  }
}

export function writeColumnPrefs(storage, prefs) {
  try { storage?.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* sin almacenamiento disponible */ }
}

export const hiddenFor = (prefs, path) => prefs[path] ?? [];
