import { readFileSync } from "node:fs";
import { getTableColumns } from "drizzle-orm";
import { getTableConfig, PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { ACTIVITY_FIELDS } from "@/lib/activity-form";
import { NUMBER_LIMITS } from "@/lib/checkin-form";
import { PROFILE_NUMBERS, WEIGHT } from "@/lib/profile-form";
import { activities, dailyCheckins, profile, weighIns } from "./schema";

/** The range each column of `table` is held to, by the column's name in the database. */
function rangesOf(table: typeof activities | typeof dailyCheckins | typeof profile | typeof weighIns) {
  const dialect = new PgDialect();
  return Object.fromEntries(
    getTableConfig(table).checks.flatMap(({ value }) => {
      const range = /\."(\w+)" between (\d+) and (\d+)$/.exec(dialect.sqlToQuery(value).sql);
      return range ? [[range[1], { min: Number(range[2]), max: Number(range[3]) }]] : [];
    }),
  );
}

describe("the limits in the database", () => {
  it.each([
    ["activities", activities, ACTIVITY_FIELDS],
    ["daily_checkins", dailyCheckins, NUMBER_LIMITS],
    ["profile", profile, PROFILE_NUMBERS],
    ["weigh_ins", weighIns, { kg: WEIGHT }],
  ] as const)("%s holds the same limits as its form", (_name, table, fields) => {
    const columns = getTableColumns(table) as Record<string, { name: string }>;
    const inForm = Object.fromEntries(Object.entries(fields).map(([key, { min, max }]) => [columns[key].name, { min, max }]));
    expect(rangesOf(table)).toMatchObject(inForm);
  });
});

describe("the list of migrations", () => {
  it("only gets later entries, because Drizzle passes over an earlier one", () => {
    const journal = JSON.parse(readFileSync("drizzle/meta/_journal.json", "utf8")) as { entries: { when: number }[] };
    const made = journal.entries.map((entry) => entry.when);
    expect(made).toEqual([...new Set(made)].sort((a, b) => a - b));
  });
});
