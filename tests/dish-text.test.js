// Check (added 2026-12-21): the "A classic ... dish, ... style." line on dish cards must not
// repeat a word, e.g. region "Home-style" used to show "Home-style style".
// Renders every why:`...` template in the shipped index.html for every region in the file.
// Run: node tests\dish-text.test.js [path\to\index.html]   (exit 1 = problem found)
// Also runs before every Android build (Gradle task checkDishText).
const fs = require("fs"), path = require("path");
const file = process.argv[2] || path.join(__dirname, "..", "android", "app", "src", "main", "assets", "www", "index.html");
const src = fs.readFileSync(file, "utf8");

const regions = new Set();
for (const m of src.matchAll(/region:"([^"]+)"/g)) regions.add(m[1]);
for (const m of src.matchAll(/regions:\[([^\]]*)\]/g)) for (const r of m[1].matchAll(/"([^"]+)"/g)) regions.add(r[1]);

const fm = src.match(/function styleOf\([^)]*\)\s*\{[^}]*\}/);
const styleOf = fm ? new Function(fm[0] + "; return styleOf;")() : undefined;

const templates = [...src.matchAll(/why:`([^`]*)`/g)].map(m => m[1]);
const problems = [];
if (!templates.length) problems.push("no why:`...` templates found (did the code change?)");
if (regions.size < 10) problems.push(`only ${regions.size} regions found (did the code change?)`);
for (const t of templates) {
  const render = new Function("r", "styleOf", "return `" + t + "`;");
  for (const region of regions) {
    let out;
    try { out = render({ cuisine: "Japanese", region }, styleOf); }
    catch (e) { problems.push(`template "${t}" failed: ${e.message}`); break; }
    if (/\b(\w+)[\s-]+\1\b/i.test(out) || /undefined|null/.test(out)) problems.push(`"${out}"`);
  }
}
if (problems.length) { console.error("checkDishText FAILED:\n  " + [...new Set(problems)].join("\n  ")); process.exit(1); }
console.log(`checkDishText OK: ${templates.length} templates x ${regions.size} regions`);
