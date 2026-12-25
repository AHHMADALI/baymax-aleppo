/**
 * Database layer: Drizzle ORM schema + @libsql/client (SQLite file by default).
 *
 * The app was originally written against Prisma/PostgreSQL. To preserve every
 * feature and call site without rewriting ~90 queries, this module exposes a
 * Prisma-compatible adapter (`db.patient.findMany({ where, include, ... })`)
 * implemented over parameterized SQL executed through the libSQL client.
 * Drizzle table definitions are built from the same metadata and exported as
 * `tables` / `drizzleDb` for any future typed Drizzle queries.
 *
 * Dates are stored as ISO-8601 text and returned as Date objects.
 * Booleans are stored as 0/1 and returned as booleans.
 * `$queryRaw` advisory-lock calls are no-ops: SQLite is single-writer and the
 * surrounding transaction + slot-conflict checks provide the same guarantee.
 */
import { createClient, type Client, type Transaction } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

type ColType = "int" | "float" | "text" | "bool" | "date";
type Col = { type: ColType; optional?: boolean; unique?: boolean; def?: unknown; fk?: string; onDelete?: string };
type Rel =
  | { kind: "belongs"; model: string; fk: string }
  | { kind: "hasMany"; model: string; fk: string }
  | { kind: "hasOne"; model: string; fk: string }
  | { kind: "m2m"; model: string; join: string; selfKey: string; otherKey: string };
type ModelDef = { table: string; pk?: string; cols: Record<string, Col>; rels: Record<string, Rel>; uniques?: string[][] };

const id: Col = { type: "int" };
const now = () => new Date();

export const MODELS: Record<string, ModelDef> = {
  user: {
    table: "User",
    cols: { id, name: { type: "text" }, email: { type: "text", unique: true }, passwordHash: { type: "text" }, role: { type: "text", def: "receptionist" }, active: { type: "bool", def: true }, sessionVersion: { type: "int", def: 0 }, createdAt: { type: "date", def: now }, updatedAt: { type: "date", def: now } },
    rels: { auditLogs: { kind: "hasMany", model: "auditLog", fk: "userId" } },
  },
  doctor: {
    table: "Doctor",
    cols: { id, name: { type: "text" }, specialty: { type: "text" }, phone: { type: "text", optional: true }, imageUrl: { type: "text", optional: true } },
    rels: {
      services: { kind: "m2m", model: "service", join: "_DoctorToService", selfKey: "A", otherKey: "B" },
      slots: { kind: "hasMany", model: "slot", fk: "doctorId" },
      appointments: { kind: "hasMany", model: "appointment", fk: "doctorId" },
      treatmentItems: { kind: "hasMany", model: "treatmentPlanItem", fk: "doctorId" },
    },
  },
  service: {
    table: "Service",
    cols: { id, name: { type: "text" }, durationMin: { type: "int", def: 30 }, price: { type: "float", def: 0 } },
    rels: {
      doctors: { kind: "m2m", model: "doctor", join: "_DoctorToService", selfKey: "B", otherKey: "A" },
      appointments: { kind: "hasMany", model: "appointment", fk: "serviceId" },
    },
  },
  patient: {
    table: "Patient",
    cols: { id, name: { type: "text" }, phone: { type: "text", unique: true }, notes: { type: "text", optional: true }, createdAt: { type: "date", def: now } },
    rels: {
      appointments: { kind: "hasMany", model: "appointment", fk: "patientId" },
      dentalFindings: { kind: "hasMany", model: "dentalFinding", fk: "patientId" },
      treatmentPlans: { kind: "hasMany", model: "treatmentPlan", fk: "patientId" },
      clinicalFiles: { kind: "hasMany", model: "clinicalFile", fk: "patientId" },
    },
  },
  slot: {
    table: "Slot",
    cols: { id, doctorId: { type: "int", fk: "Doctor" }, dateTime: { type: "date" }, booked: { type: "bool", def: false } },
    rels: { doctor: { kind: "belongs", model: "doctor", fk: "doctorId" }, appointment: { kind: "hasOne", model: "appointment", fk: "slotId" } },
    uniques: [["doctorId", "dateTime"]],
  },
  appointment: {
    table: "Appointment",
    cols: {
      id, patientId: { type: "int", fk: "Patient" }, doctorId: { type: "int", fk: "Doctor" }, serviceId: { type: "int", fk: "Service" },
      slotId: { type: "int", optional: true, unique: true, fk: "Slot" }, dateTime: { type: "date" },
      status: { type: "text", def: "confirmed" }, channel: { type: "text", def: "dashboard" }, notes: { type: "text", optional: true },
      createdAt: { type: "date", def: now }, updatedAt: { type: "date", def: now },
    },
    rels: {
      patient: { kind: "belongs", model: "patient", fk: "patientId" }, doctor: { kind: "belongs", model: "doctor", fk: "doctorId" },
      service: { kind: "belongs", model: "service", fk: "serviceId" }, slot: { kind: "belongs", model: "slot", fk: "slotId" },
    },
  },
  clinicSettings: {
    table: "ClinicSettings",
    cols: {
      id, clinicName: { type: "text", def: "عيادة الشفاء" }, tagline: { type: "text", def: "رعاية متكاملة لابتسامتك" },
      phone: { type: "text", def: "" }, address: { type: "text", def: "" }, mapUrl: { type: "text", def: "" }, logoUrl: { type: "text", def: "" },
      timezone: { type: "text", def: "Asia/Damascus" }, currency: { type: "text", def: "USD" }, updatedAt: { type: "date", def: now },
    },
    rels: {},
  },
  workingHour: {
    table: "WorkingHour",
    cols: { id, weekday: { type: "int", unique: true }, isOpen: { type: "bool", def: true }, startTime: { type: "text", def: "09:00" }, endTime: { type: "text", def: "17:00" }, breakFrom: { type: "text", optional: true }, breakTo: { type: "text", optional: true } },
    rels: {},
  },
  holiday: { table: "Holiday", cols: { id, date: { type: "date", unique: true }, title: { type: "text", def: "عطلة" } }, rels: {} },
  auditLog: {
    table: "AuditLog",
    cols: { id, userId: { type: "int", optional: true, fk: "User", onDelete: "SET NULL" }, action: { type: "text" }, entity: { type: "text" }, entityId: { type: "text", optional: true }, details: { type: "text", optional: true }, ipAddress: { type: "text", optional: true }, createdAt: { type: "date", def: now } },
    rels: { user: { kind: "belongs", model: "user", fk: "userId" } },
  },
  notification: { table: "Notification", cols: { id, title: { type: "text" }, body: { type: "text" }, type: { type: "text", def: "info" }, read: { type: "bool", def: false }, createdAt: { type: "date", def: now } }, rels: {} },
  bookingSession: {
    table: "BookingSession",
    cols: { id, sessionKey: { type: "text", unique: true }, payload: { type: "text" }, expiresAt: { type: "date" }, updatedAt: { type: "date", def: now } },
    rels: {},
  },
  dentalFinding: {
    table: "DentalFinding",
    cols: { id, patientId: { type: "int", fk: "Patient", onDelete: "CASCADE" }, toothNumber: { type: "int" }, condition: { type: "text" }, surface: { type: "text", def: "all" }, status: { type: "text", def: "observed" }, notes: { type: "text", optional: true }, recordedBy: { type: "text", optional: true }, createdAt: { type: "date", def: now } },
    rels: { patient: { kind: "belongs", model: "patient", fk: "patientId" } },
  },
  treatmentPlan: {
    table: "TreatmentPlan",
    cols: { id, patientId: { type: "int", fk: "Patient", onDelete: "CASCADE" }, title: { type: "text", def: "الخطة العلاجية" }, status: { type: "text", def: "active" }, notes: { type: "text", optional: true }, createdBy: { type: "text", optional: true }, createdAt: { type: "date", def: now }, updatedAt: { type: "date", def: now } },
    rels: { patient: { kind: "belongs", model: "patient", fk: "patientId" }, items: { kind: "hasMany", model: "treatmentPlanItem", fk: "planId" } },
  },
  treatmentPlanItem: {
    table: "TreatmentPlanItem",
    cols: {
      id, planId: { type: "int", fk: "TreatmentPlan", onDelete: "CASCADE" }, toothNumber: { type: "int" }, surfaces: { type: "text", def: "all" },
      procedureName: { type: "text" }, price: { type: "float", def: 0 }, doctorId: { type: "int", optional: true, fk: "Doctor", onDelete: "SET NULL" },
      sessionsPlanned: { type: "int", def: 1 }, sessionsCompleted: { type: "int", def: 0 }, status: { type: "text", def: "planned" },
      notes: { type: "text", optional: true }, createdAt: { type: "date", def: now }, updatedAt: { type: "date", def: now },
    },
    rels: { plan: { kind: "belongs", model: "treatmentPlan", fk: "planId" }, doctor: { kind: "belongs", model: "doctor", fk: "doctorId" } },
  },
  clinicalFile: {
    table: "ClinicalFile",
    cols: { id, patientId: { type: "int", fk: "Patient", onDelete: "CASCADE" }, category: { type: "text", def: "other" }, originalName: { type: "text" }, storedName: { type: "text", unique: true }, mimeType: { type: "text" }, sizeBytes: { type: "int" }, uploadedBy: { type: "text", optional: true }, createdAt: { type: "date", def: now } },
    rels: { patient: { kind: "belongs", model: "patient", fk: "patientId" } },
  },
  loginAttempt: {
    table: "LoginAttempt", pk: "key",
    cols: { key: { type: "text" }, attempts: { type: "int", def: 0 }, windowStartedAt: { type: "date", def: now }, blockedUntil: { type: "date", optional: true }, updatedAt: { type: "date", def: now } },
    rels: {},
  },
};

/** DDL generated from the metadata above (kept in sync with scripts/init-db.mjs). */
export function ddlStatements(): string[] {
  const stmts: string[] = [];
  for (const def of Object.values(MODELS)) {
    const parts: string[] = [];
    for (const [name, col] of Object.entries(def.cols)) {
      if (name === "id") { parts.push(`"id" INTEGER PRIMARY KEY AUTOINCREMENT`); continue; }
      if (def.pk === name) { parts.push(`"${name}" TEXT PRIMARY KEY`); continue; }
      const sqlType = col.type === "int" || col.type === "bool" ? "INTEGER" : col.type === "float" ? "REAL" : "TEXT";
      let s = `"${name}" ${sqlType}`;
      if (!col.optional) s += " NOT NULL";
      if (col.unique) s += " UNIQUE";
      if (col.fk) s += ` REFERENCES "${col.fk}"("id") ON DELETE ${col.onDelete ?? "RESTRICT"}`;
      parts.push(s);
    }
    for (const u of def.uniques ?? []) parts.push(`UNIQUE (${u.map((c) => `"${c}"`).join(", ")})`);
    stmts.push(`CREATE TABLE IF NOT EXISTS "${def.table}" (${parts.join(", ")})`);
  }
  stmts.push(`CREATE TABLE IF NOT EXISTS "_DoctorToService" ("A" INTEGER NOT NULL REFERENCES "Doctor"("id") ON DELETE CASCADE, "B" INTEGER NOT NULL REFERENCES "Service"("id") ON DELETE CASCADE, PRIMARY KEY ("A", "B"))`);
  return stmts;
}

// ---- Drizzle schema (typed tables for future Drizzle queries) ----
export const tables: Record<string, any> = {};
for (const [model, def] of Object.entries(MODELS)) {
  const cols: Record<string, unknown> = {};
  for (const [name, col] of Object.entries(def.cols)) {
    cols[name] = name === "id" ? integer("id").primaryKey({ autoIncrement: true })
      : col.type === "int" || col.type === "bool" ? integer(name)
      : col.type === "float" ? real(name) : text(name);
  }
  tables[model] = sqliteTable(def.table, cols as never);
}

const globalForDb = globalThis as unknown as { __clinicDbClient?: Client; __clinicDbReady?: Promise<void> };
// SnapDeploy's container filesystem is read-only except /tmp, so a relative
// file: database moves to /tmp in production (ephemeral; reseeds on boot).
const dbUrl = process.env.NODE_ENV === "production"
  ? (process.env.DATABASE_URL || "file:./dev.db").replace("file:./", "file:/tmp/")
  : process.env.DATABASE_URL || "file:./dev.db";
export const client: Client = globalForDb.__clinicDbClient ?? createClient({ url: dbUrl });
if (process.env.NODE_ENV !== "production") globalForDb.__clinicDbClient = client;
export const drizzleDb = drizzle(client);

async function ensureDb(): Promise<void> {
  if (!globalForDb.__clinicDbReady) {
    globalForDb.__clinicDbReady = (async () => {
      await client.execute("PRAGMA foreign_keys = ON");
      await client.execute("PRAGMA busy_timeout = 10000");
      await client.batch(ddlStatements().map((sql) => ({ sql, args: [] })), "write");
    })().catch((e) => { globalForDb.__clinicDbReady = undefined; throw e; });
  }
  return globalForDb.__clinicDbReady;
}

// ---- value conversion ----
function toDb(col: Col | undefined, v: unknown): string | number | null {
  if (v === undefined || v === null) return null;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "boolean") return v ? 1 : 0;
  if (col?.type === "date" && typeof v === "string") return new Date(v).toISOString();
  return v as string | number;
}
function fromDb(col: Col, v: unknown): unknown {
  if (v === null || v === undefined) return null;
  if (col.type === "date") return new Date(String(v));
  if (col.type === "bool") return Number(v) !== 0;
  if (col.type === "int" || col.type === "float") return Number(v);
  return String(v);
}
function hydrate(model: string, row: Record<string, unknown>): Record<string, unknown> {
  const def = MODELS[model]; const out: Record<string, unknown> = {};
  for (const [name, col] of Object.entries(def.cols)) out[name] = fromDb(col, row[name]);
  return out;
}

// ---- where builder ----
type Exec = Pick<Client, "execute">;
const q = (s: string) => `"${s}"`;

function fieldCond(model: string, alias: string, field: string, value: unknown, args: unknown[]): string {
  const col = MODELS[model].cols[field];
  const ref = `${alias}.${q(field)}`;
  if (value === null) return `${ref} IS NULL`;
  if (value instanceof Date || typeof value !== "object") { args.push(toDb(col, value)); return `${ref} = ?`; }
  const ops = value as Record<string, unknown>; const parts: string[] = [];
  for (const [op, v] of Object.entries(ops)) {
    if (v === undefined) continue;
    switch (op) {
      case "equals": parts.push(v === null ? `${ref} IS NULL` : (args.push(toDb(col, v)), `${ref} = ?`)); break;
      case "not": parts.push(v === null ? `${ref} IS NOT NULL` : (args.push(toDb(col, v)), `${ref} <> ?`)); break;
      case "in": case "notIn": {
        const list = (v as unknown[]).filter((x) => x !== undefined);
        if (!list.length) { parts.push(op === "in" ? "1=0" : "1=1"); break; }
        list.forEach((x) => args.push(toDb(col, x)));
        parts.push(`${ref} ${op === "in" ? "IN" : "NOT IN"} (${list.map(() => "?").join(",")})`); break;
      }
      case "gt": args.push(toDb(col, v)); parts.push(`${ref} > ?`); break;
      case "gte": args.push(toDb(col, v)); parts.push(`${ref} >= ?`); break;
      case "lt": args.push(toDb(col, v)); parts.push(`${ref} < ?`); break;
      case "lte": args.push(toDb(col, v)); parts.push(`${ref} <= ?`); break;
      case "contains": args.push(`%${String(v).replace(/[%_\\]/g, "\\$&")}%`); parts.push(`${ref} LIKE ? ESCAPE '\\'`); break;
      case "startsWith": args.push(`${String(v).replace(/[%_\\]/g, "\\$&")}%`); parts.push(`${ref} LIKE ? ESCAPE '\\'`); break;
      case "endsWith": args.push(`%${String(v).replace(/[%_\\]/g, "\\$&")}`); parts.push(`${ref} LIKE ? ESCAPE '\\'`); break;
      case "mode": break; // SQLite LIKE is case-insensitive for ASCII
      default: throw new Error(`Unsupported where operator: ${op}`);
    }
  }
  return parts.length ? `(${parts.join(" AND ")})` : "1=1";
}

let aliasSeq = 0;
function whereSql(model: string, alias: string, where: Record<string, unknown> | undefined, args: unknown[]): string {
  if (!where) return "";
  const def = MODELS[model]; const parts: string[] = [];
  for (const [key, value] of Object.entries(where)) {
    if (value === undefined) continue;
    if (key === "AND" || key === "OR") {
      const list = Array.isArray(value) ? value : [value];
      const sub = list.map((w) => whereSql(model, alias, w as Record<string, unknown>, args) || "1=1");
      parts.push(`(${sub.join(key === "AND" ? " AND " : " OR ")})`); continue;
    }
    if (key === "NOT") {
      const list = Array.isArray(value) ? value : [value];
      parts.push(`NOT (${list.map((w) => whereSql(model, alias, w as Record<string, unknown>, args) || "1=1").join(" AND ")})`); continue;
    }
    if (def.cols[key]) { parts.push(fieldCond(model, alias, key, value, args)); continue; }
    if (def.rels[key]) {
      const rel = def.rels[key]; const target = MODELS[rel.model]; const a = `r${++aliasSeq}`;
      const v = value as Record<string, unknown>;
      const inner = (v.some ?? v.is ?? v.every ?? v) as Record<string, unknown>;
      const cond = whereSql(rel.model, a, inner, args);
      let exists: string;
      if (rel.kind === "belongs") exists = `EXISTS (SELECT 1 FROM ${q(target.table)} ${a} WHERE ${a}."id" = ${alias}.${q(rel.fk)}${cond ? ` AND ${cond}` : ""})`;
      else if (rel.kind === "m2m") exists = `EXISTS (SELECT 1 FROM ${q(rel.join)} j${aliasSeq} JOIN ${q(target.table)} ${a} ON ${a}."id" = j${aliasSeq}.${q(rel.otherKey)} WHERE j${aliasSeq}.${q(rel.selfKey)} = ${alias}."id"${cond ? ` AND ${cond}` : ""})`;
      else exists = `EXISTS (SELECT 1 FROM ${q(target.table)} ${a} WHERE ${a}.${q(rel.fk)} = ${alias}."id"${cond ? ` AND ${cond}` : ""})`;
      parts.push(v.none ? `NOT ${exists}` : exists); continue;
    }
    // compound unique key, e.g. doctorId_dateTime: { doctorId, dateTime }
    if (value && typeof value === "object" && !(value instanceof Date)) {
      const sub = whereSql(model, alias, value as Record<string, unknown>, args);
      if (sub) { parts.push(sub); continue; }
    }
    throw new Error(`Unknown where field ${key} on ${model}`);
  }
  return parts.join(" AND ");
}

function orderSql(model: string, alias: string, orderBy: unknown): string {
  if (!orderBy) return "";
  const list = Array.isArray(orderBy) ? orderBy : [orderBy];
  const parts: string[] = [];
  for (const o of list) for (const [field, dir] of Object.entries(o as Record<string, unknown>)) {
    if (!MODELS[model].cols[field]) continue;
    const d = typeof dir === "object" && dir ? String((dir as Record<string, unknown>).sort ?? "asc") : String(dir);
    parts.push(`${alias}.${q(field)} ${d.toLowerCase() === "desc" ? "DESC" : "ASC"}`);
  }
  return parts.length ? ` ORDER BY ${parts.join(", ")}` : "";
}

// ---- relation loading ----
async function loadRelation(exec: Exec, model: string, relName: string, rows: Record<string, unknown>[], spec: unknown): Promise<void> {
  const rel = MODELS[model].rels[relName]; const target = MODELS[rel.model];
  const opts = (spec === true ? {} : spec) as Record<string, any>;
  const ids = [...new Set(rows.map((r) => (rel.kind === "belongs" ? r[rel.fk] : r.id)).filter((x) => x != null))] as number[];
  const empty = rel.kind === "belongs" || rel.kind === "hasOne" ? null : [];
  if (!ids.length) { rows.forEach((r) => (r[relName] = empty)); return; }
  const args: unknown[] = []; let sql: string;
  const extraWhere = opts.where ? whereSql(rel.model, "t", opts.where, args) : "";
  if (rel.kind === "belongs") {
    sql = `SELECT t.* FROM ${q(target.table)} t WHERE t."id" IN (${ids.map(() => "?").join(",")})${extraWhere ? ` AND ${extraWhere}` : ""}`;
    args.unshift(...ids);
  } else if (rel.kind === "m2m") {
    sql = `SELECT t.*, j.${q(rel.selfKey)} AS "__self" FROM ${q(rel.join)} j JOIN ${q(target.table)} t ON t."id" = j.${q(rel.otherKey)} WHERE j.${q(rel.selfKey)} IN (${ids.map(() => "?").join(",")})${extraWhere ? ` AND ${extraWhere}` : ""}${orderSql(rel.model, "t", opts.orderBy)}`;
    args.unshift(...ids);
  } else {
    sql = `SELECT t.* FROM ${q(target.table)} t WHERE t.${q(rel.fk)} IN (${ids.map(() => "?").join(",")})${extraWhere ? ` AND ${extraWhere}` : ""}${orderSql(rel.model, "t", opts.orderBy)}`;
    args.unshift(...ids);
  }
  const res = await exec.execute({ sql, args: args as never[] });
  let items = res.rows.map((row) => ({ raw: row as Record<string, unknown>, obj: hydrate(rel.model, row as Record<string, unknown>) }));
  if (opts.include || opts.select) await applyIncludeSelect(exec, rel.model, items.map((i) => i.obj), opts);
  if (opts.take != null && rel.kind !== "belongs") {
    const seen = new Map<unknown, number>();
    items = items.filter((i) => { const k = rel.kind === "m2m" ? i.raw.__self : i.obj[(rel as { fk: string }).fk]; const n = (seen.get(k) ?? 0) + 1; seen.set(k, n); return n <= opts.take; });
  }
  for (const row of rows) {
    if (rel.kind === "belongs") row[relName] = items.find((i) => i.obj.id === row[rel.fk])?.obj ?? null;
    else if (rel.kind === "hasOne") row[relName] = items.find((i) => i.obj[rel.fk] === row.id)?.obj ?? null;
    else if (rel.kind === "m2m") row[relName] = items.filter((i) => Number(i.raw.__self) === Number(row.id)).map((i) => i.obj);
    else row[relName] = items.filter((i) => i.obj[rel.fk] === row.id).map((i) => i.obj);
  }
}

async function applyIncludeSelect(exec: Exec, model: string, rows: Record<string, unknown>[], opts: Record<string, any>): Promise<Record<string, unknown>[]> {
  const def = MODELS[model];
  const include = (opts.include ?? {}) as Record<string, unknown>;
  const select = opts.select as Record<string, unknown> | undefined;
  for (const [key, spec] of Object.entries(include)) {
    if (key === "_count") {
      const sel = ((spec as Record<string, any>)?.select ?? {}) as Record<string, unknown>;
      for (const row of rows) {
        const counts: Record<string, number> = {};
        for (const relName of Object.keys(sel)) {
          const rel = def.rels[relName]; if (!rel) { counts[relName] = 0; continue; }
          const sql = rel.kind === "m2m"
            ? `SELECT COUNT(*) AS c FROM ${q(rel.join)} WHERE ${q(rel.selfKey)} = ?`
            : `SELECT COUNT(*) AS c FROM ${q(MODELS[rel.model].table)} WHERE ${q(rel.fk)} = ?`;
          const r = await exec.execute({ sql, args: [row.id as never] });
          counts[relName] = Number((r.rows[0] as Record<string, unknown>).c);
        }
        row._count = counts;
      }
    } else if (def.rels[key] && spec) await loadRelation(exec, model, key, rows, spec);
  }
  if (select) {
    for (const [key, spec] of Object.entries(select)) {
      if (def.rels[key] && spec) await loadRelation(exec, model, key, rows, spec);
      else if (key === "_count" && spec) await applyIncludeSelect(exec, model, rows, { include: { _count: spec } });
    }
    return rows.map((row) => {
      const out: Record<string, unknown> = {};
      for (const key of Object.keys(select)) if (select[key]) out[key] = row[key];
      return out;
    });
  }
  return rows;
}

// ---- model adapter ----
function splitData(model: string, data: Record<string, any>): { scalars: Record<string, unknown>; nested: [string, any][] } {
  const def = MODELS[model]; const scalars: Record<string, unknown> = {}; const nested: [string, any][] = [];
  for (const [key, value] of Object.entries(data ?? {})) {
    if (value === undefined) continue;
    if (def.cols[key]) scalars[key] = value;
    else if (def.rels[key]) {
      const rel = def.rels[key];
      if (rel.kind === "belongs" && value?.connect?.id != null) scalars[rel.fk] = value.connect.id;
      else if (rel.kind === "belongs" && value?.disconnect) scalars[rel.fk] = null;
      else nested.push([key, value]);
    }
  }
  return { scalars, nested };
}

function makeModel(exec: Exec, model: string) {
  const def = MODELS[model];
  async function findMany(opts: Record<string, any> = {}): Promise<any[]> {
    const args: unknown[] = [];
    const where = whereSql(model, "t", opts.where, args);
    let sql = `SELECT t.* FROM ${q(def.table)} t${where ? ` WHERE ${where}` : ""}${orderSql(model, "t", opts.orderBy)}`;
    if (opts.take != null) { sql += " LIMIT ?"; args.push(opts.take); }
    if (opts.skip != null) { if (opts.take == null) sql += " LIMIT -1"; sql += " OFFSET ?"; args.push(opts.skip); }
    const res = await exec.execute({ sql, args: args as never[] });
    const rows = res.rows.map((r) => hydrate(model, r as Record<string, unknown>));
    return applyIncludeSelect(exec, model, rows, opts);
  }
  async function findFirst(opts: Record<string, any> = {}): Promise<any> {
    const rows = await findMany({ ...opts, take: 1 });
    return rows[0] ?? null;
  }
  async function create(opts: Record<string, any>): Promise<any> {
    const { scalars, nested } = splitData(model, opts.data ?? {});
    for (const [name, col] of Object.entries(def.cols)) {
      if (scalars[name] === undefined && col.def !== undefined) scalars[name] = typeof col.def === "function" ? (col.def as () => unknown)() : col.def;
    }
    const fields = Object.keys(scalars).filter((f) => scalars[f] !== undefined);
    const sql = fields.length
      ? `INSERT INTO ${q(def.table)} (${fields.map(q).join(", ")}) VALUES (${fields.map(() => "?").join(", ")}) RETURNING *`
      : `INSERT INTO ${q(def.table)} DEFAULT VALUES RETURNING *`;
    const res = await exec.execute({ sql, args: fields.map((f) => toDb(def.cols[f], scalars[f])) as never[] });
    const row = hydrate(model, res.rows[0] as Record<string, unknown>);
    for (const [relName, value] of nested) {
      const rel = def.rels[relName];
      if (rel.kind === "m2m") {
        const connect = value?.connect ? (Array.isArray(value.connect) ? value.connect : [value.connect]) : [];
        for (const c of connect) {
          await exec.execute({ sql: `INSERT OR IGNORE INTO ${q(rel.join)} (${q(rel.selfKey)}, ${q(rel.otherKey)}) VALUES (?, ?)`, args: [row.id as never, c.id as never] });
        }
      }
    }
    const [out] = await applyIncludeSelect(exec, model, [row], opts);
    return out;
  }
  async function update(opts: Record<string, any>): Promise<any> {
    const existing = await findFirst({ where: opts.where });
    if (!existing) throw new Error(`Record to update not found (${model}).`);
    const { scalars, nested } = splitData(model, opts.data ?? {});
    for (const [f, v] of Object.entries(scalars)) {
      if (v && typeof v === "object" && !(v instanceof Date)) {
        const o = v as Record<string, number>;
        if (o.increment != null) scalars[f] = Number(existing[f] ?? 0) + o.increment;
        else if (o.decrement != null) scalars[f] = Number(existing[f] ?? 0) - o.decrement;
        else if (o.set !== undefined) scalars[f] = o.set;
      }
    }
    if (def.cols.updatedAt && scalars.updatedAt === undefined) scalars.updatedAt = new Date();
    const pk = def.pk ?? "id";
    const fields = Object.keys(scalars).filter((f) => scalars[f] !== undefined && f !== pk);
    if (fields.length) {
      await exec.execute({
        sql: `UPDATE ${q(def.table)} SET ${fields.map((f) => `${q(f)} = ?`).join(", ")} WHERE ${q(pk)} = ?`,
        args: [...fields.map((f) => toDb(def.cols[f], scalars[f])), existing[pk]] as never[],
      });
    }
    for (const [relName, value] of nested) {
      const rel = def.rels[relName];
      if (rel.kind === "m2m") {
        if (value?.set) await exec.execute({ sql: `DELETE FROM ${q(rel.join)} WHERE ${q(rel.selfKey)} = ?`, args: [existing.id as never] });
        const connect = value?.connect ?? value?.set ?? [];
        for (const c of Array.isArray(connect) ? connect : [connect]) {
          await exec.execute({ sql: `INSERT OR IGNORE INTO ${q(rel.join)} (${q(rel.selfKey)}, ${q(rel.otherKey)}) VALUES (?, ?)`, args: [existing.id as never, c.id as never] });
        }
        const disconnect = value?.disconnect ? (Array.isArray(value.disconnect) ? value.disconnect : [value.disconnect]) : [];
        for (const c of disconnect) {
          await exec.execute({ sql: `DELETE FROM ${q(rel.join)} WHERE ${q(rel.selfKey)} = ? AND ${q(rel.otherKey)} = ?`, args: [existing.id as never, c.id as never] });
        }
      }
    }
    return findFirst({ where: { [def.pk ?? "id"]: existing[def.pk ?? "id"] }, include: opts.include, select: opts.select });
  }
  return {
    findMany, findFirst, create, update,
    findUnique: findFirst,
    async findUniqueOrThrow(opts: Record<string, any> = {}): Promise<any> {
      const row = await findFirst(opts);
      if (!row) throw new Error(`Record not found (${model}).`);
      return row;
    },
    async count(opts: Record<string, any> = {}): Promise<number> {
      const args: unknown[] = [];
      const where = whereSql(model, "t", opts.where, args);
      const res = await exec.execute({ sql: `SELECT COUNT(*) AS c FROM ${q(def.table)} t${where ? ` WHERE ${where}` : ""}`, args: args as never[] });
      return Number((res.rows[0] as Record<string, unknown>).c);
    },
    async delete(opts: Record<string, any>): Promise<any> {
      const existing = await findFirst({ where: opts.where });
      if (!existing) throw new Error(`Record to delete not found (${model}).`);
      for (const rel of Object.values(def.rels)) {
        if (rel.kind === "m2m") await exec.execute({ sql: `DELETE FROM ${q(rel.join)} WHERE ${q(rel.selfKey)} = ?`, args: [existing.id as never] });
      }
      await exec.execute({ sql: `DELETE FROM ${q(def.table)} WHERE ${q(def.pk ?? "id")} = ?`, args: [existing[def.pk ?? "id"] as never] });
      return existing;
    },
    async deleteMany(opts: Record<string, any> = {}): Promise<{ count: number }> {
      const args: unknown[] = [];
      const where = whereSql(model, q(def.table), opts.where, args);
      for (const rel of Object.values(def.rels)) {
        if (rel.kind === "m2m") {
          const a2: unknown[] = [];
          const w2 = whereSql(model, "t", opts.where, a2);
          await exec.execute({ sql: `DELETE FROM ${q(rel.join)} WHERE ${q(rel.selfKey)} IN (SELECT t."id" FROM ${q(def.table)} t${w2 ? ` WHERE ${w2}` : ""})`, args: a2 as never[] });
        }
      }
      const res = await exec.execute({ sql: `DELETE FROM ${q(def.table)}${where ? ` WHERE ${where}` : ""}`, args: args as never[] });
      return { count: res.rowsAffected };
    },
    async updateMany(opts: Record<string, any>): Promise<{ count: number }> {
      const { scalars } = splitData(model, opts.data ?? {});
      if (def.cols.updatedAt && scalars.updatedAt === undefined) scalars.updatedAt = new Date();
      const fields = Object.keys(scalars).filter((f) => scalars[f] !== undefined);
      if (!fields.length) return { count: 0 };
      const args: unknown[] = fields.map((f) => toDb(def.cols[f], scalars[f]));
      const where = whereSql(model, q(def.table), opts.where, args);
      const res = await exec.execute({
        sql: `UPDATE ${q(def.table)} SET ${fields.map((f) => `${q(f)} = ?`).join(", ")}${where ? ` WHERE ${where}` : ""}`,
        args: args as never[],
      });
      return { count: res.rowsAffected };
    },
    async upsert(opts: Record<string, any>): Promise<any> {
      const existing = await findFirst({ where: opts.where });
      if (existing) return update({ where: opts.where, data: opts.update ?? {}, include: opts.include, select: opts.select });
      return create({ data: opts.create ?? {}, include: opts.include, select: opts.select });
    },
  };
}

export type ModelApi = ReturnType<typeof makeModel>;
export type Db = { [K in keyof typeof MODELS]: ModelApi } & {
  $transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
  $queryRaw(...args: unknown[]): Promise<unknown[]>;
  $executeRaw(...args: unknown[]): Promise<number>;
  $disconnect(): Promise<void>;
};

// Seed lazily on the first query as well as from instrumentation.ts: some
// container images do not run the instrumentation hook, and an unseeded
// clinic (no owner, no doctors) would be useless. Guarded to run once.
const seedState = globalThis as unknown as { __clinicSeeded?: boolean; __clinicSeeding?: boolean };
async function maybeSeed(): Promise<void> {
  if (seedState.__clinicSeeded || seedState.__clinicSeeding) return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  try {
    const { seedIfEmpty } = await import("./seed");
    await seedIfEmpty();
    seedState.__clinicSeeded = true;
  } catch (e) {
    console.error("[seed] failed:", e);
  }
}

function makeDb(exec: Exec, inTx: boolean): Db {
  const out: Record<string, unknown> = {};
  for (const model of Object.keys(MODELS)) {
    const api = makeModel(exec, model);
    const wrapped: Record<string, unknown> = {};
    for (const [name, fn] of Object.entries(api)) {
      wrapped[name] = async (...args: unknown[]) => { if (!inTx) { await ensureDb(); await maybeSeed(); } return (fn as (...a: unknown[]) => unknown)(...args); };
    }
    out[model] = wrapped;
  }
  out.$queryRaw = async () => []; // advisory locks: no-op on SQLite (see header)
  out.$executeRaw = async () => 0;
  out.$disconnect = async () => undefined;
  out.$transaction = async (fn: (tx: Db) => Promise<unknown>) => {
    if (inTx) return fn(makeDb(exec, true));
    await ensureDb();
    let tx: Transaction;
    try { tx = await client.transaction("write"); }
    catch { return fn(makeDb(client, false)); } // fallback: sequential, conflict checks still apply
    try {
      const result = await fn(makeDb(tx, true));
      await tx.commit();
      return result;
    } catch (e) {
      try { await tx.rollback(); } catch { /* already closed */ }
      throw e;
    }
  };
  return out as Db;
}

export const db: Db = makeDb(client, false);
