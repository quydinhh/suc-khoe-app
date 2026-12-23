// Vercel "Ignored Build Step" (ignoreCommand in vercel.json): exit code 1 lets
// the build run, exit code 0 cancels it. Only production builds run, because
// the build applies migrations and every environment shares one database.
//
// This is a script, as in Vercel's docs, because the inline test
// `[ "$VERCEL_ENV" != "production" ]` cancelled a production build.
const target = process.env.VERCEL_ENV;
console.log(`Ignored Build Step: VERCEL_ENV=${target ?? "(unset)"}`);
process.exit(target === "production" ? 1 : 0);
