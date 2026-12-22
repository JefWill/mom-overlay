import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  formatDataValidationReport,
  validateGameDataCore,
} from "../src/engine/dataValidationCore.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, "..", "data");

function loadJson(filename) {
  return JSON.parse(fs.readFileSync(path.join(dataDir, filename), "utf-8"));
}

const report = validateGameDataCore({
  heroes: loadJson("heroes.json"),
  souvenirs: loadJson("souvenirs.json"),
  items: loadJson("items.json"),
  antiques: loadJson("antiques.json"),
  routes: loadJson("routes.json"),
  augments: loadJson("augments.json"),
  strangeExchange: loadJson("strange_exchange.json"),
});

console.log(formatDataValidationReport(report));

if (report.hardErrors.length > 0) {
  process.exit(1);
}
