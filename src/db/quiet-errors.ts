import { DrizzleQueryError } from "drizzle-orm";

type PostgresError = { code?: string; message?: string };

/** Postgres repeats the offending value in errors of this class, "invalid input syntax" for example. */
const DATA_EXCEPTION = "22";

/**
 * Drizzle puts the values of a failed query into its error, and Next.js prints
 * the whole error to the server log. Those values are health numbers and
 * private notes, so an error is printed as what went wrong in which statement.
 */
export function describeQueryError(error: DrizzleQueryError): string {
  const { code = "", message = "" } = (error.cause ?? {}) as PostgresError;
  const reason = code.startsWith(DATA_EXCEPTION) ? "a value was not accepted" : message;
  return `Database error ${code}: ${reason}\n  in: ${error.query}`;
}

/** Node prints an object through this method when it has one. */
const INSPECT = Symbol.for("nodejs.util.inspect.custom");

export function quietQueryErrors(): void {
  Object.defineProperty(DrizzleQueryError.prototype, INSPECT, {
    configurable: true,
    value(this: DrizzleQueryError) {
      return describeQueryError(this);
    },
  });
}
