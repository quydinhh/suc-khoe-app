import { getTableColumns, sql, type SQL } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";

/**
 * For `onConflictDoUpdate`: true when a new row differs from the stored one.
 * Saving the same numbers again then leaves `updated_at` alone, which tells
 * whether something new came in. `source` is not a number.
 */
export function differs(table: PgTable, input: object): SQL {
  const columns = getTableColumns(table);
  const names = Object.keys(input).filter((name) => name !== "source" && name in columns);
  const stored = sql.join(names.map((name) => sql`${columns[name]}`), sql`, `);
  const given = sql.join(names.map((name) => sql`excluded.${sql.identifier(columns[name].name)}`), sql`, `);
  return sql`(${stored}) is distinct from (${given})`;
}
