const isBlank = (raw) => typeof raw === "string" && raw.trim() === "";
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Valor inicial del campo de formulario para una columna. */
export function toForm(col, value) {
  if (col.kind === "bool") return Boolean(value);
  if (value === null || value === undefined) return "";
  if (col.kind === "stringArray") return value.join("\n");
  if (col.kind === "object") return JSON.stringify(value, null, 2);
  return String(value);
}

/** Convierte el valor del formulario al valor de la API; `error` describe el problema. */
export function fromForm(col, raw) {
  if (col.kind === "bool") return { ok: true, value: Boolean(raw) };
  if (isBlank(raw) || raw === undefined || raw === null) {
    return col.nullable ? { ok: true, value: null } : { ok: false, error: `${col.name} es obligatorio` };
  }
  switch (col.kind) {
    case "number": {
      const value = Number(raw);
      return Number.isFinite(value) ? { ok: true, value } : { ok: false, error: `${col.name} debe ser un número` };
    }
    case "int": {
      const value = Number(raw);
      return Number.isInteger(value) && value >= 0 ? { ok: true, value } : { ok: false, error: `${col.name} debe ser un entero positivo` };
    }
    case "enum":
      return col.values.includes(raw) ? { ok: true, value: raw } : { ok: false, error: `${col.name} no es válido` };
    case "stringArray":
      return { ok: true, value: String(raw).split("\n").map((line) => line.trim()).filter(Boolean) };
    case "object": {
      try {
        const value = JSON.parse(raw);
        if (typeof value === "object" && value !== null && !Array.isArray(value)) return { ok: true, value };
      } catch { /* se informa abajo */ }
      return { ok: false, error: `${col.name} debe ser un objeto JSON válido` };
    }
    default:
      return { ok: true, value: String(raw) };
  }
}

export const rowKey = (resource, row) => resource.keys.map((key) => row[key.name]);

/** Campos modificados respecto a la fila original (las claves no se pueden cambiar). */
export function buildPatch(resource, row, form) {
  const values = {};
  for (const col of resource.columns) {
    if (form[col.name] === undefined) continue;
    const parsed = fromForm(col, form[col.name]);
    if (!parsed.ok) return parsed;
    if (!same(parsed.value, row[col.name])) values[col.name] = parsed.value;
  }
  return { ok: true, values };
}

/** Cuerpo de un alta: claves y columnas obligatorias; las opcionales o anulables vacías se omiten. */
export function buildCreate(resource, form) {
  const values = {};
  for (const col of [...resource.keys, ...resource.columns]) {
    const isKey = resource.keys.includes(col);
    const raw = form[col.name];
    const empty = raw === undefined || isBlank(raw);
    if (empty && col.kind !== "bool" && !isKey && (col.optional || col.nullable)) continue;
    if (col.kind === "bool" && raw === undefined && !isKey && (col.optional || col.nullable)) continue;
    const parsed = fromForm(col, raw);
    if (!parsed.ok) return parsed;
    values[col.name] = parsed.value;
  }
  return { ok: true, values };
}
