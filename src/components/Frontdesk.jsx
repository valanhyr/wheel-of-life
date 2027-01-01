import React, { useCallback, useEffect, useState } from "react";
import {
  bulkUpdate, createDraft, createRow, listRows, listVersionRows, listVersions, loadDraft, publishDraft, updateRow,
} from "../data/frontdesk-client.js";
import {
  bulkAssign, buildBulkFromPending, filterRows, groupResources, hiddenFor, keyId, pendingCount, readColumnPrefs, referenceOptions,
  resourceLabel, setCell, sortRows, toggleSort, visibleColumns, writeColumnPrefs,
} from "../data/frontdesk-catalog.js";
import { buildCreate, buildPatch, rowKey, toForm } from "../data/frontdesk-form.js";

const LONG_TEXT = new Set([
  "text", "body", "description", "headline", "question", "condition", "action_logic", "resources",
  "questionnaire_hint", "transversal_note", "label", "title",
]);
const COMPLEX = new Set(["stringArray", "object"]);
const LOOKUP_RESOURCES = ["areas", "response-scales", "score-bands", "dimensions", "questions"];
const DEFAULT_FILTERS = { query: "", areaId: "", active: "all" };

const cell = (value) => {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "Sí" : "No";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
};

const hasActive = (resource) => Boolean(resource?.columns.some((c) => c.name === "active"));
const hasArea = (resource) => Boolean(resource) && (resource.path === "areas" || [...resource.keys, ...resource.columns].some((c) => c.name === "area_id"));
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const versionLabel = (v, draftId) => {
  if (v.status === "draft") return `Borrador #${v.id}${v.id === draftId ? " (editable)" : ""}`;
  return `${v.status === "published" ? "Publicada" : "Archivada"} #${v.id}`;
};

/** Opciones del desplegable de una columna (incluye el valor actual aunque ya no exista en el catálogo). */
function optionsFor(col, row, lookups, current) {
  if (col.kind === "enum") return col.values.map((v) => ({ value: v, label: v }));
  const base = referenceOptions(col.name, row, lookups);
  if (!base) return null;
  const options = [...base];
  if (current && !options.some((o) => o.value === current)) options.push({ value: current, label: `${current} (actual)` });
  if (col.nullable) options.unshift({ value: "", label: "—" });
  return options;
}

function Select({ options, ...props }) {
  return (
    <select {...props}>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

/** Control compacto para una celda o para el valor de una acción en bloque. */
function ValueInput({ col, row, lookups, value, label, disabled, onChange }) {
  const options = optionsFor(col, row, lookups, typeof value === "string" ? value : undefined);
  if (col.kind === "bool") {
    return <input type="checkbox" aria-label={label} checked={Boolean(value)} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />;
  }
  if (options) {
    return <Select aria-label={label} value={value ?? ""} options={options} disabled={disabled} onChange={(e) => onChange(e.target.value)} />;
  }
  if (col.kind === "number" || col.kind === "int") {
    return <input type="number" aria-label={label} value={value ?? ""} step={col.kind === "int" ? 1 : "any"} min={col.kind === "int" ? 0 : undefined} disabled={disabled} onChange={(e) => onChange(e.target.value)} />;
  }
  return <input type="text" aria-label={label} value={value ?? ""} disabled={disabled} onChange={(e) => onChange(e.target.value)} />;
}

/** Campo del formulario completo de una fila. */
function Field({ col, row, lookups, value, disabled, onChange }) {
  const id = `ff-${col.name}`;
  const label = `${col.name}${col.nullable || col.optional ? "" : " *"}`;
  const options = optionsFor(col, row, lookups, typeof value === "string" ? value : undefined);
  let input;
  if (col.kind === "bool") {
    input = <input type="checkbox" id={id} checked={Boolean(value)} disabled={disabled} onChange={(e) => onChange(col.name, e.target.checked)} />;
  } else if (options) {
    input = <Select id={id} value={value ?? ""} options={options} disabled={disabled} onChange={(e) => onChange(col.name, e.target.value)} />;
  } else if (col.kind === "number" || col.kind === "int") {
    input = <input type="number" id={id} value={value ?? ""} step={col.kind === "int" ? 1 : "any"} min={col.kind === "int" ? 0 : undefined} disabled={disabled} onChange={(e) => onChange(col.name, e.target.value)} />;
  } else if (COMPLEX.has(col.kind) || LONG_TEXT.has(col.name)) {
    input = <textarea id={id} rows={col.kind === "object" ? 6 : 3} value={value ?? ""} disabled={disabled} onChange={(e) => onChange(col.name, e.target.value)} />;
  } else {
    input = <input type="text" id={id} value={value ?? ""} disabled={disabled} onChange={(e) => onChange(col.name, e.target.value)} />;
  }
  return (
    <div className="editor__field frontdesk__field">
      <label htmlFor={id}>{label}</label>
      {input}
      {col.kind === "stringArray" && <span className="editor__help">Un elemento por línea.</span>}
    </div>
  );
}

function RowEditor({ resource, editing, form, formError, lookups, busy, onChange, onSave, onCancel }) {
  const isNew = editing.mode === "new";
  const context = isNew ? form : editing.row;
  return (
    <form className="frontdesk__form" onSubmit={(e) => { e.preventDefault(); onSave?.(); }}>
      <h2 className="ui-text">{isNew ? "Nueva fila" : `Editar ${resource.keys.map((k) => editing.row[k.name]).join(" / ")}`}</h2>
      {resource.keys.map((col) => <Field key={col.name} col={col} row={context} lookups={lookups} value={form[col.name]} disabled={busy || !isNew} onChange={onChange} />)}
      {resource.columns.map((col) => <Field key={col.name} col={col} row={{ ...context, ...form }} lookups={lookups} value={form[col.name]} disabled={busy} onChange={onChange} />)}
      {formError && <p className="hint" role="alert">{formError}</p>}
      <div className="editor__actions">
        <button type="submit" className="btn" disabled={busy}>{isNew ? "Crear fila" : "Guardar cambios"}</button>
        <button type="button" className="btn btn--ghost" onClick={onCancel} disabled={busy}>Cancelar</button>
      </div>
    </form>
  );
}

function ColumnsMenu({ resource, hidden, onToggleColumn, onResetColumns }) {
  return (
    <details className="frontdesk__columns">
      <summary>Columnas</summary>
      <div className="frontdesk__columns-list">
        {[...resource.keys, ...resource.columns].map((c) => {
          const isKey = resource.keys.includes(c);
          return (
            <label key={c.name}>
              <input type="checkbox" aria-label={`Mostrar columna ${c.name}`} checked={isKey || !hidden.includes(c.name)} disabled={isKey}
                onChange={() => onToggleColumn?.(c.name)} />
              <span>{c.name}</span>
            </label>
          );
        })}
        {hidden.length > 0 && <button type="button" className="btn btn--ghost" onClick={onResetColumns}>Restablecer columnas</button>}
      </div>
    </details>
  );
}

function Filters({ resource, rows, shown, filters, lookups, hidden, onFilters, onToggleColumn, onResetColumns }) {
  return (
    <div className="frontdesk__filters">
      <input type="search" aria-label="Buscar" placeholder="Buscar…" value={filters.query} onChange={(e) => onFilters?.({ query: e.target.value })} />
      {hasArea(resource) && (
        <Select aria-label="Área" value={filters.areaId} onChange={(e) => onFilters?.({ areaId: e.target.value })}
          options={[{ value: "", label: "Todas las áreas" }, ...(lookups.areas ?? []).map((a) => ({ value: a.id, label: a.name }))]} />
      )}
      {hasActive(resource) && (
        <Select aria-label="Estado" value={filters.active} onChange={(e) => onFilters?.({ active: e.target.value })}
          options={[{ value: "all", label: "Todas" }, { value: "active", label: "Visibles" }, { value: "inactive", label: "Ocultas" }]} />
      )}
      <ColumnsMenu resource={resource} hidden={hidden} onToggleColumn={onToggleColumn} onResetColumns={onResetColumns} />
      <span className="frontdesk__count">{`${shown} de ${rows} filas`}</span>
    </div>
  );
}

function BulkBar({ resource, count, lookups, bulk, busy, onBulk, onBulkApply, onQuickActive }) {
  const editable = resource.columns.filter((c) => !COMPLEX.has(c.kind));
  const col = editable.find((c) => c.name === bulk.column);
  return (
    <div className="frontdesk__bulk" role="group" aria-label="Acciones en bloque">
      <strong>{plural(count, "seleccionada", "seleccionadas")}</strong>
      {hasActive(resource) && (
        <>
          <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => onQuickActive?.(false)}>Ocultar selección</button>
          <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => onQuickActive?.(true)}>Mostrar selección</button>
        </>
      )}
      <Select aria-label="Columna" value={bulk.column} disabled={busy}
        options={[{ value: "", label: "Columna…" }, ...editable.map((c) => ({ value: c.name, label: c.name }))]}
        onChange={(e) => onBulk?.({ column: e.target.value, value: "" })} />
      {col && <ValueInput col={col} row={undefined} lookups={lookups} value={bulk.value} label="Valor" disabled={busy} onChange={(value) => onBulk?.({ value })} />}
      <button type="button" className="btn" disabled={busy || !col} onClick={onBulkApply}>Aplicar a la selección</button>
    </div>
  );
}

function SortHeader({ name, sort, onSort }) {
  const active = sort?.column === name;
  const ariaSort = active ? (sort.dir === "asc" ? "ascending" : "descending") : "none";
  return (
    <th scope="col" aria-sort={ariaSort}>
      <button type="button" className="frontdesk__sort" onClick={() => onSort?.(name)}>
        {name}{active ? (sort.dir === "asc" ? " ▲" : " ▼") : null}
      </button>
    </th>
  );
}

function RowsTable({ resource, rows, columns, editable, busy, lookups, pending, selection, sort, onSort, onCell, onEdit, onToggleActive, onToggleRow, onToggleAll }) {
  if (rows.length === 0) return <p className="hint">No hay filas que mostrar.</p>;
  const toggle = hasActive(resource);
  const ids = rows.map((row) => keyId(resource, row));
  return (
    <div className="frontdesk__table-wrap">
      <table className="frontdesk__table">
        <thead>
          <tr>
            {editable && (
              <th scope="col">
                <input type="checkbox" aria-label="Seleccionar todas" checked={ids.length > 0 && ids.every((id) => selection.includes(id))} onChange={() => onToggleAll?.(ids)} />
              </th>
            )}
            {columns.map((c) => <SortHeader key={c.name} name={c.name} sort={sort} onSort={onSort} />)}
            {editable && <th scope="col">Acciones</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const id = keyId(resource, row);
            const label = resource.keys.map((k) => row[k.name]).join(" / ");
            const fields = pending[id]?.fields ?? {};
            return (
              <tr key={id} className={row.active === false ? "is-inactive" : undefined}>
                {editable && (
                  <td>
                    <input type="checkbox" aria-label={`Seleccionar ${label}`} checked={selection.includes(id)} onChange={() => onToggleRow?.(id)} />
                  </td>
                )}
                {columns.map((c) => {
                  const isKey = resource.keys.some((k) => k.name === c.name);
                  if (!editable || isKey || COMPLEX.has(c.kind)) return <td key={c.name}>{cell(row[c.name])}</td>;
                  const edited = fields[c.name] !== undefined;
                  const value = edited ? fields[c.name] : toForm(c, row[c.name]);
                  return (
                    <td key={c.name} className={edited ? "is-pending" : undefined}>
                      <ValueInput col={c} row={{ ...row, ...fields }} lookups={lookups} value={value} label={`${c.name} ${label}`} disabled={busy} onChange={(raw) => onCell?.(row, c, raw)} />
                    </td>
                  );
                })}
                {editable && (
                  <td className="frontdesk__actions">
                    <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => onEdit?.(row)}>Editar fila</button>
                    {toggle && (
                      <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => onToggleActive?.(row)}>
                        {row.active === false ? "Mostrar" : "Ocultar"}
                      </button>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
export function FrontdeskView({
  state, selected = null, rows = [], busy = false, notice = "", editing = null, form = {}, formError = "",
  versions = [], viewing, lookups = {}, filters = DEFAULT_FILTERS, selection = [], bulk = { column: "", value: "" }, pending = {},
  mode = "view", sort = null, hiddenColumns = [],
  onSelect, onCreate, onPublish, onNew, onEdit, onToggleActive, onChange, onSave, onCancel,
  onMode, onSort, onToggleColumn, onResetColumns, onViewVersion, onFilters, onToggleRow, onToggleAll, onBulk, onBulkApply, onQuickActive, onCell, onSavePending, onDiscardPending,
}) {
  let body;
  if (state.status === "checking") {
    body = <p className="hint" role="status">Comprobando acceso…</p>;
  } else if (state.status === "unauthenticated") {
    body = <p className="hint">Necesitas iniciar sesión. <a href="/api/v1/auth/google">Iniciar sesión con Google</a></p>;
  } else if (state.status === "forbidden") {
    body = <p className="hint">Tu cuenta no tiene permisos de administrador para editar el catálogo.</p>;
  } else if (state.status === "error") {
    body = <p className="hint" role="alert">{state.message}</p>;
  } else if (state.status === "no-draft") {
    body = (
      <>
        <p className="editor__help">No hay ningún borrador. Crea uno a partir de la versión publicada para empezar a editar.</p>
        <div className="editor__actions">
          <button type="button" className="btn" onClick={onCreate} disabled={busy}>Crear borrador</button>
        </div>
      </>
    );
  } else {
    const draftId = state.version.id;
    const current = viewing ?? draftId;
    const readOnly = current !== draftId;
    const resource = state.resources.find((r) => r.path === selected);
    const editable = !readOnly && mode === "edit";
    const shown = resource ? sortRows(filterRows(resource.path, rows, filters), sort) : [];
    const count = pendingCount(pending);
    body = (
      <>
        <div className="frontdesk__bar">
          <label className="frontdesk__version">
            <span>Versión</span>
            <Select aria-label="Versión" value={current} disabled={busy}
              options={(versions.length ? versions : [state.version]).map((v) => ({ value: v.id, label: versionLabel(v, draftId) }))}
              onChange={(e) => onViewVersion?.(Number(e.target.value))} />
          </label>
          {readOnly
            ? <span className="frontdesk__badge">Solo lectura</span>
            : (
              <>
                <div className="frontdesk__modes" role="group" aria-label="Modo">
                  {[["view", "Visualizar"], ["edit", "Editar"]].map(([value, label]) => (
                    <button key={value} type="button" className={`btn btn--ghost${mode === value ? " is-active" : ""}`}
                      disabled={busy} aria-pressed={mode === value} onClick={() => onMode?.(value)}>{label}</button>
                  ))}
                </div>
                <button type="button" className="btn" onClick={onPublish} disabled={busy}>Publicar borrador</button>
              </>
            )}
        </div>
        {!readOnly && (
          <p className="editor__help">
            Borrador #{state.version.id}{state.version.note ? ` · ${state.version.note}` : ""}. Los cambios no se ven en la web hasta publicarlo.
          </p>
        )}
        <div className="frontdesk__layout">
          <nav className="frontdesk__nav" aria-label="Recursos del catálogo">
            {groupResources(state.resources).map((group) => (
              <details key={group.id} open>
                <summary>{group.label}</summary>
                {group.resources.map((r) => (
                  <button key={r.path} type="button" className={`frontdesk__link${r.path === selected ? " is-active" : ""}`}
                    aria-pressed={r.path === selected} disabled={busy} onClick={() => onSelect?.(r.path)}>{resourceLabel(r.path)}</button>
                ))}
              </details>
            ))}
          </nav>
          <section className="frontdesk__main" aria-label="Contenido del recurso">
            {!selected && <p className="hint">Elige un recurso en el menú para ver y editar sus filas.</p>}
            {selected && resource && (
              <>
                <h2 className="ui-text">{resourceLabel(selected)}</h2>
                <Filters resource={resource} rows={rows.length} shown={shown.length} filters={filters} lookups={lookups} hidden={hiddenColumns}
                  onFilters={onFilters} onToggleColumn={onToggleColumn} onResetColumns={onResetColumns} />
                {editable && count > 0 && (
                  <div className="frontdesk__pending" role="status">
                    <button type="button" className="btn" disabled={busy} onClick={onSavePending}>{`Guardar ${plural(count, "cambio", "cambios")}`}</button>
                    <button type="button" className="btn btn--ghost" disabled={busy} onClick={onDiscardPending}>Descartar</button>
                  </div>
                )}
                {editable && selection.length > 0 && (
                  <BulkBar resource={resource} count={selection.length} lookups={lookups} bulk={bulk} busy={busy} onBulk={onBulk} onBulkApply={onBulkApply} onQuickActive={onQuickActive} />
                )}
                {editable && !editing && (
                  <div className="editor__actions">
                    <button type="button" className="btn" onClick={onNew} disabled={busy}>Nueva fila</button>
                  </div>
                )}
                {editable && editing && (
                  <RowEditor resource={resource} editing={editing} form={form} formError={formError} lookups={lookups} busy={busy} onChange={onChange} onSave={onSave} onCancel={onCancel} />
                )}
                <RowsTable resource={resource} rows={shown} columns={visibleColumns(resource, hiddenColumns)} editable={editable} busy={busy} lookups={lookups}
                  pending={pending} selection={selection} sort={sort} onSort={onSort} onCell={onCell} onEdit={onEdit} onToggleActive={onToggleActive} onToggleRow={onToggleRow} onToggleAll={onToggleAll} />
              </>
            )}
          </section>
        </div>
      </>
    );
  }

  return (
    <article className="ui-section frontdesk">
      <p className="editor__eyebrow">Frontdesk</p>
      <h1 className="ui-text">Edición del catálogo</h1>
      {notice && <p className="hint" role="status">{notice}</p>}
      {body}
    </article>
  );
}

function browserStorage() {
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
}

const emptyForm = (resource) => Object.fromEntries([...resource.keys, ...resource.columns].map((col) => [
  col.name,
  col.kind === "bool" ? col.name === "active" : col.kind === "enum" ? col.values[0] : "",
]));

export default function Frontdesk() {
  const [state, setState] = useState({ status: "checking" });
  const [versions, setVersions] = useState([]);
  const [viewing, setViewing] = useState(null);
  const [selected, setSelected] = useState(null);
  const [rows, setRows] = useState([]);
  const [lookups, setLookups] = useState({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});
  const [formError, setFormError] = useState("");
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [selection, setSelection] = useState([]);
  const [bulk, setBulk] = useState({ column: "", value: "" });
  const [pending, setPending] = useState({});
  const [mode, setMode] = useState("view");
  const [sort, setSort] = useState(null);
  const [prefs, setPrefs] = useState(() => readColumnPrefs(browserStorage()));

  const draftId = state.status === "draft" ? state.version.id : null;
  const current = viewing ?? draftId;
  const resource = state.status === "draft" ? state.resources.find((r) => r.path === selected) : undefined;
  const fetchRows = useCallback((path, signal) => (
    current === draftId ? listRows(path, fetch, signal) : listVersionRows(current, path, fetch, signal)
  ), [current, draftId]);

  const refresh = useCallback(async (signal) => {
    try {
      const next = await loadDraft(fetch, signal);
      if (signal?.aborted) return;
      setState(next);
      if (next.status === "draft") setVersions(await listVersions(fetch, signal));
    } catch (error) {
      if (error.name !== "AbortError") setState({ status: "error", message: error.message });
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    refresh(controller.signal);
    return () => controller.abort();
  }, [refresh]);

  const reloadLookups = useCallback(async (signal) => {
    if (current == null) return;
    try {
      const entries = await Promise.all(LOOKUP_RESOURCES.map(async (path) => [path, await listVersionRows(current, path, fetch, signal)]));
      if (!signal?.aborted) setLookups(Object.fromEntries(entries));
    } catch (error) {
      if (error.name !== "AbortError") setNotice(error.message);
    }
  }, [current]);

  useEffect(() => {
    const controller = new AbortController();
    reloadLookups(controller.signal);
    return () => controller.abort();
  }, [reloadLookups]);

  useEffect(() => {
    if (state.status !== "draft" || !selected || current == null) return undefined;
    const controller = new AbortController();
    fetchRows(selected, controller.signal)
      .then(setRows)
      .catch((error) => { if (error.name !== "AbortError") setNotice(error.message); });
    return () => controller.abort();
  }, [state.status, selected, current, fetchRows]);

  useEffect(() => {
    if (pendingCount(pending) === 0) return undefined;
    const warn = (event) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending]);

  function closeEditor() {
    setEditing(null);
    setForm({});
    setFormError("");
  }

  function resetWork() {
    closeEditor();
    setPending({});
    setSelection([]);
    setBulk({ column: "", value: "" });
  }

  const confirmDiscard = () => pendingCount(pending) === 0 || window.confirm("Hay cambios sin guardar. ¿Descartarlos?");

  async function run(action, message, { reload = false } = {}) {
    setBusy(true);
    setNotice("");
    try {
      await action();
      if (reload) {
        setRows(await listRows(selected));
        await reloadLookups();
      } else {
        setSelected(null);
        setRows([]);
        setViewing(null);
        setMode("view");
        await refresh();
      }
      resetWork();
      setNotice(message);
    } catch (error) {
      if (editing) setFormError(error.message); else setNotice(error.message);
    } finally {
      setBusy(false);
    }
  }

  function applyChanges(built, message) {
    if (!built.ok) { setNotice(built.error); return; }
    if (built.changes.length === 0) { setNotice("Sin cambios."); return; }
    run(() => bulkUpdate(selected, built.changes), message, { reload: true });
  }

  function save() {
    setFormError("");
    if (editing.mode === "new") {
      const built = buildCreate(resource, form);
      if (!built.ok) { setFormError(built.error); return; }
      run(() => createRow(selected, built.values), "Fila creada.", { reload: true });
      return;
    }
    const built = buildPatch(resource, editing.row, form);
    if (!built.ok) { setFormError(built.error); return; }
    if (Object.keys(built.values).length === 0) { closeEditor(); setNotice("Sin cambios."); return; }
    run(() => updateRow(selected, rowKey(resource, editing.row), built.values), "Cambios guardados.", { reload: true });
  }

  return (
    <FrontdeskView
      state={state}
      versions={versions}
      viewing={current ?? undefined}
      selected={selected}
      rows={rows}
      lookups={lookups}
      busy={busy}
      notice={notice}
      editing={editing}
      form={form}
      formError={formError}
      filters={filters}
      selection={selection}
      bulk={bulk}
      pending={pending}
      mode={mode}
      sort={sort}
      hiddenColumns={hiddenFor(prefs, selected)}
      onMode={(value) => { if (value === mode) return; if (value === "view" && !confirmDiscard()) return; if (value === "view") resetWork(); setMode(value); }}
      onSort={(column) => setSort((currentSort) => toggleSort(currentSort, column))}
      onToggleColumn={(name) => setPrefs((currentPrefs) => {
        const hidden = hiddenFor(currentPrefs, selected);
        const next = hidden.includes(name) ? hidden.filter((x) => x !== name) : [...hidden, name];
        const updated = { ...currentPrefs, [selected]: next };
        if (next.length === 0) delete updated[selected];
        writeColumnPrefs(browserStorage(), updated);
        return updated;
      })}
      onResetColumns={() => setPrefs((currentPrefs) => {
        const updated = { ...currentPrefs };
        delete updated[selected];
        writeColumnPrefs(browserStorage(), updated);
        return updated;
      })}
      onViewVersion={(id) => { if (confirmDiscard()) { resetWork(); setRows([]); setViewing(id); } }}
      onSelect={(path) => { if (confirmDiscard()) { resetWork(); setRows([]); setFilters(DEFAULT_FILTERS); setSort(null); setSelected(path); } }}
      onFilters={(partial) => setFilters((currentFilters) => ({ ...currentFilters, ...partial }))}
      onCreate={() => run(() => createDraft(), "Borrador creado.")}
      onPublish={() => {
        if (window.confirm("¿Publicar el borrador? Pasará a ser el catálogo que ven los usuarios.")) {
          run(() => publishDraft(), "Borrador publicado.");
        }
      }}
      onNew={() => { setNotice(""); setForm(emptyForm(resource)); setEditing({ mode: "new" }); }}
      onEdit={(row) => {
        setNotice("");
        setForm(Object.fromEntries([...resource.keys, ...resource.columns].map((col) => [col.name, toForm(col, row[col.name])])));
        setEditing({ mode: "edit", row });
      }}
      onToggleActive={(row) => applyChanges(bulkAssign(resource, rows, [keyId(resource, row)], "active", row.active === false), row.active === false ? "Fila mostrada." : "Fila oculta.")}
      onChange={(name, value) => setForm((currentForm) => ({ ...currentForm, [name]: value }))}
      onSave={save}
      onCancel={closeEditor}
      onToggleRow={(id) => setSelection((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))}
      onToggleAll={(ids) => setSelection((currentIds) => (ids.every((id) => currentIds.includes(id)) ? currentIds.filter((id) => !ids.includes(id)) : [...new Set([...currentIds, ...ids])]))}
      onBulk={(partial) => setBulk((currentBulk) => ({ ...currentBulk, ...partial }))}
      onBulkApply={() => applyChanges(bulkAssign(resource, rows, selection, bulk.column, bulk.value), "Cambio aplicado a la selección.")}
      onQuickActive={(value) => applyChanges(bulkAssign(resource, rows, selection, "active", value), value ? "Filas mostradas." : "Filas ocultas.")}
      onCell={(row, col, raw) => setPending((currentPending) => setCell(currentPending, resource, row, col, raw))}
      onSavePending={() => applyChanges(buildBulkFromPending(resource, rows, pending), "Cambios guardados.")}
      onDiscardPending={() => setPending({})}
    />
  );
}
