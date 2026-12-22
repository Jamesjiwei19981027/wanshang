import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";

const sourceRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../src");

function loadTs(relativePath) {
  const filename = resolve(sourceRoot, relativePath);
  const source = readFileSync(filename, "utf8");
  const compiled = ts.transpileModule(source, {
    fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const mod = { exports: {} };
  const fn = vm.runInNewContext(`(function(require, module, exports) {\n${compiled}\n})`, {
    console,
  }, { filename });
  fn(() => { throw new Error("Unexpected import"); }, mod, mod.exports);
  return mod.exports;
}

const {
  parseProductDescription,
  formatDescriptionValue,
  selectComparisonColumns,
  selectConfigHighlights,
  mergeTechnicalSpecs,
} = loadTs("lib/product-description.ts");

test("WS-AXLE-005 multi-tonnage disc brake series parses all 8 configurations, features, and notes", () => {
  const raw = `The WANSHANG American-type disc brake trailer axle series combines air disc braking with round axle tube construction. The series covers eight catalogue configurations with rated axle loads ranging from 10 to 25 metric tonnes.

Different brake disc diameters, axle tube dimensions and mounting specifications are provided to meet different trailer requirements.

Key Features

- Resistance to brake fade at high temperatures
- Responsive braking performance
- Self-adjusting brake clearance
- Rapid braking performance recovery after water exposure
- Multiple axle load configurations
- Customisable track width

### General Technical Specifications

Brake type: Air disc brake
Catalogue-rated axle loads: 10, 12, 13, 14, 16, 18, 20 and 25 tonnes
Standard track (SP, including wheel rims): 1840 mm
Axle tube shape: Round

Technical Configurations

Configuration 01 — 10 Ton

Rated axle load: 10,000 kg
Brake disc diameter: 400 mm
Axle tube: Ø127 × 10 mm
Minimum spring seat centre distance: 920 mm
Brake chamber spacing: 330 mm
Wheel studs: 10 × M22 × 1.5 ISO
Maximum overall length: 2170 mm
Recommended rim: 7.0V-20
Axle weight: 340 kg

Configuration 03 — 13 Ton

Rated axle load: 13,000 kg
Brake disc diameter: 430 mm
Axle tube: Ø127 × 14 mm
Minimum spring seat centre distance: 960 mm
Brake chamber spacing: 340 mm
Wheel studs: 10 × M22 × 1.5 ISO
Maximum overall length: 2185 mm
Recommended rim: 7.5V-20
Axle weight: 390 kg

### Customisation Options

Track width can be customised according to customer requirements.

### Ordering and Quotation

Please provide your required axle load and track width.`;

  const parsed = parseProductDescription(raw);
  assert.equal(parsed.intro.length, 2);
  assert.equal(parsed.features.length, 1);
  assert.equal(parsed.features[0].items.length, 6);
  assert.equal(parsed.generalSpecs.length, 4);
  assert.equal(parsed.configurations.length, 2);
  assert.equal(parsed.configurations[0].shortLabel, "10 Ton");
  assert.equal(parsed.configurations[1].shortLabel, "13 Ton");
  assert.equal(parsed.configurations[1].label, "Configuration 03 — 13 Ton");
  assert.equal(parsed.configurations[1].specs.length, 9);
  assert.equal(parsed.notes.length, 2);
  assert.equal(parsed.hasConvertibleValues, true);

  const highlights = selectConfigHighlights(parsed.configurations[1], 4);
  assert.equal(highlights.length, 4);
  assert.equal(highlights[0].label, "Rated axle load");
  assert.equal(highlights[1].label, "Brake disc diameter");

  const columns = selectComparisonColumns(parsed.configurations, 6);
  assert.ok(columns.length >= 4);
  assert.equal(columns[0].key, "rated_capacity");
});

test("WS-AXLE-003 numbered model series parses each model code and monitoring features", () => {
  const raw = `The WANSHANG WSAZD13FB Series combines a lightweight trailer axle design with intelligent monitoring and safety alerts.

### Smart Monitoring and Safety Features

- Tire pressure and temperature alerts
- Wheel hub overheating alerts
- Brake lining wear alerts

### General Technical Specifications

Rated axle load: 13,000 kg
Standard track (SP, including wheel rims): 1840 mm

### Available Models and Configurations

### 01. WSAZD13FB03A2CC-1840

Brake size: 420 × 180 mm
Axle tube: 150 × 150 × 11 mm
PCD: 335 mm
Axle weight: 330 kg

### 04. WSAZD13FB09A4CC-1840

Brake size: 420 × 220 mm
Axle tube: 150 × 150 × 12 mm
PCD: 285.75 mm
Axle weight: 350 kg`;

  const parsed = parseProductDescription(raw);
  assert.equal(parsed.configurations.length, 2);
  assert.equal(parsed.configurations[0].code, "WSAZD13FB03A2CC-1840");
  assert.equal(parsed.configurations[0].shortLabel, "WSAZD13FB03A2CC-1840");
  assert.equal(parsed.configurations[1].code, "WSAZD13FB09A4CC-1840");
  assert.equal(parsed.features[0].items.length, 3);
});

test("WS-AXLE-006 grouped pipe tables expand into structured configurations preserving tube group", () => {
  const raw = `13 Ton American-type outboard trailer axle series.

Common specifications

Rated axle load: 13,000 kg
Brake type and size: Air drum, 420 × 180 mm

Round tube configuration

Axle tube: Ø127 × 18 mm
Standard track (SP, including wheel rims): 1816 mm
Axle weight: 360 kg

Model | Wheel studs | PCD | Centre bore
WSD13YA12A2CC-1816 | 10 × M22 × 1.5 ISO | 335 mm | 281 mm
WSD13YA11A2CC-1816 | 10 × M22 × 1.5 ISO | 285.75 mm | 221 mm

Square tube configuration

Axle tube: 150 × 150 × 12 mm
Standard track (SP, including wheel rims): 1840 mm
Axle weight: 340 kg

Model | Wheel studs | PCD | Centre bore
WSD13FB03A2CC-1840 | 10 × M22 × 1.5 ISO | 335 mm | 281 mm`;

  const parsed = parseProductDescription(raw);
  assert.equal(parsed.configurations.length, 3);
  assert.equal(parsed.configurations[0].group, "Round tube");
  assert.equal(parsed.configurations[0].code, "WSD13YA12A2CC-1816");
  assert.equal(parsed.configurations[2].group, "Square tube");
  assert.equal(parsed.configurations[2].code, "WSD13FB03A2CC-1840");
  assert.ok(parsed.configurations[0].specs.some((s) => s.label === "Axle tube" && s.value === "Ø127 × 18 mm"));
  assert.ok(parsed.configurations[0].specs.some((s) => s.label === "PCD" && s.value === "335 mm"));

  // Single-newline variant where group heading and KV lines are in one block
  const compact = parseProductDescription(`Round tube configuration\nAxle tube: Ø127 × 18 mm\nAxle weight: 360 kg\n\nModel | PCD\nWSD13YA12A2CC-1816 | 335 mm`);
  assert.equal(compact.configurations.length, 1);
  assert.equal(compact.configurations[0].group, "Round tube");
  assert.ok(compact.configurations[0].specs.some((s) => s.label === "Axle tube"));
});

test("WS-AXLE-002 single model description parses specs and merges without duplicating backend specs", () => {
  const raw = `WANSHANG model WSD16FB03A4CJ-1850 is a straight American-type trailer axle with a rated axle load of 16 metric tonnes (16,000 kg).

Technical Specifications

Model: WSD16FB03A4CJ-1850
Rated axle load: 16,000 kg
Brake size: 420 × 220 mm
Track (SP, including wheel rims): 1850 mm
Weight: 410 kg

Configuration and Ordering

Please provide your required axle load and track.`;

  const parsed = parseProductDescription(raw);
  assert.equal(parsed.configurations.length, 0);
  assert.equal(parsed.generalSpecs.length, 5);
  assert.equal(parsed.notes.length, 1);

  const backendSpecs = [
    { key: "rated_capacity", label: "Rated capacity", type: "number", display: { metric: "16,000 kg", imperial: "35,274 lb" }, value: 16000 },
  ];
  const merged = mergeTechnicalSpecs(backendSpecs, parsed.generalSpecs, "imperial");
  // Model is omitted and Rated axle load deduplicates with Rated capacity
  assert.equal(merged.length, 4);
  assert.equal(merged[0].label, "Rated capacity");
  assert.equal(merged[0].value, "35,274 lb");
  assert.equal(merged[1].label, "Brake size");
  assert.equal(merged[1].value, "420 × 220 mm");
  assert.equal(merged[2].label, "Track (SP, including wheel rims)");
  assert.equal(merged[2].value, "72.83 in");
  assert.equal(merged[3].label, "Weight");
  assert.equal(merged[3].value, "904 lb");
});

test("scalar unit conversion keeps compound industry dimensions verbatim", () => {
  assert.equal(formatDescriptionValue("16,000 kg", "imperial"), "35,274 lb");
  assert.equal(formatDescriptionValue("16,000 kg", "metric"), "16,000 kg");
  assert.equal(formatDescriptionValue("2185 mm", "imperial"), "86.02 in");
  assert.equal(formatDescriptionValue("2185 mm", "metric"), "2,185 mm");
  assert.equal(formatDescriptionValue("Ø127 × 14 mm", "imperial"), "Ø127 × 14 mm");
  assert.equal(formatDescriptionValue("420 × 220 mm", "imperial"), "420 × 220 mm");
  assert.equal(formatDescriptionValue("10 × 335 mm PCD", "imperial"), "10 × 335 mm PCD");
  assert.equal(formatDescriptionValue("7.5V-20", "imperial"), "7.5V-20");
});

test("plain prose descriptions for future categories fall back gracefully", () => {
  const raw = `Heavy-duty two-speed trailer landing gear with sand shoe base.\n\nSuitable for flatbed and tanker semi-trailers.`;
  const parsed = parseProductDescription(raw);
  assert.equal(parsed.configurations.length, 0);
  assert.equal(parsed.intro.length, 2);
  assert.equal(parsed.generalSpecs.length, 0);
  assert.equal(parsed.hasConvertibleValues, false);
});
