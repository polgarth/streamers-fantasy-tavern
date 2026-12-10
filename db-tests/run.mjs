// Runs the database suites against the database in DATABASE_URL (or .env.local).
// Every suite is rolled back, so it is safe against a real database:
//   npm run test:db              all suites
//   npm run test:db -- messages  suites whose file name contains "messages"
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import postgres from "postgres";
import { createHarness, Rollback } from "./harness.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));

function databaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const envFile = path.join(here, "..", ".env.local");
  const match =
    fs.existsSync(envFile) && fs.readFileSync(envFile, "utf8").match(/^DATABASE_URL=(.*)$/m);
  if (match) return match[1].trim().replace(/^["']|["']$/g, "");
  console.error("Set DATABASE_URL (or add it to .env.local) to run the database tests.");
  process.exit(2);
}

const filter = process.argv[2];
const suiteDir = path.join(here, "suites");
const files = fs
  .readdirSync(suiteDir)
  .filter((file) => file.endsWith(".mjs") && (!filter || file.includes(filter)))
  .sort();
const sql = postgres(databaseUrl(), { max: 1, onnotice: () => {} });

let failed = 0;
let passed = 0;
for (const file of files) {
  const suite = await import(pathToFileURL(path.join(suiteDir, file)).href);
  let harness;
  try {
    await sql.begin(async (tx) => {
      harness = createHarness(tx);
      await suite.default(harness);
      throw new Rollback();
    });
  } catch (error) {
    if (!(error instanceof Rollback)) {
      harness?.results.push({ name: "suite crashed", pass: false, detail: error.message });
    }
  }
  console.log(`\n${suite.title ?? file}`);
  for (const result of harness?.results ?? []) {
    console.log(
      `  ${result.pass ? "✓" : "✗"} ${result.name}${result.pass ? "" : `\n      ${result.detail}`}`,
    );
    if (result.pass) passed++;
    else failed++;
  }
}
await sql.end();
console.log(`\n${passed} passed, ${failed} failed (all changes rolled back)`);
process.exit(failed ? 1 : 0);
