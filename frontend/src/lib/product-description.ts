import type { ProductSpec, UnitSystem } from "@/lib/types";

export type SpecPair = {
  label: string;
  value: string;
};

export type ProductConfiguration = {
  id: string;
  code: string;
  shortLabel: string;
  subLabel: string;
  label: string;
  group?: string;
  specs: SpecPair[];
};

export type FeatureGroup = {
  title: string;
  items: string[];
};

export type TextNoteBlock = {
  title: string;
  paragraphs: string[];
};

export type ParsedProductDescription = {
  intro: string[];
  features: FeatureGroup[];
  generalSpecs: SpecPair[];
  configurations: ProductConfiguration[];
  notes: TextNoteBlock[];
  hasConvertibleValues: boolean;
};

const FEATURE_HEADINGS = new Set([
  "key features",
  "smart monitoring and safety features",
  "brake size options",
  "features",
  "highlights",
]);

const GENERAL_SPEC_HEADINGS = new Set([
  "general technical specifications",
  "technical specifications",
  "common specifications",
  "specifications",
]);

const CONFIG_SECTION_HEADINGS = new Set([
  "technical configurations",
  "available models and configurations",
  "available configurations",
  "configurations",
]);

const NOTE_HEADINGS = new Set([
  "customisation options",
  "customization options",
  "ordering and quotation",
  "configuration and ordering",
  "ordering notes",
  "notes",
]);

const CONFIG_TITLE_PATTERN = /^(?:configuration\s+(\d+)(?:\s*[—–-]\s*(.+))?|(\d{1,2})\.\s*([A-Z0-9][A-Z0-9/_-]{3,}))$/i;
const GROUP_CONFIG_PATTERN = /^(.+?)\s+configuration:?$/i;
const KV_LINE_PATTERN = /^([A-Za-z][A-Za-z0-9\s()/%.,&'-]{1,64}):\s+(.+)$/;

const SINGLE_MASS_PATTERN = /^(\d{1,3}(?:,\d{3})*(?:\.\d+)?|\d+(?:\.\d+)?)\s*(kg|kgs|lb|lbs)$/i;
const SINGLE_LENGTH_PATTERN = /^(\d{1,3}(?:,\d{3})*(?:\.\d+)?|\d+(?:\.\d+)?)\s*(mm|in)$/i;

const KEY_NORMALIZE_MAP: Record<string, string> = {
  "rated axle load": "rated_capacity",
  "rated capacity": "rated_capacity",
  "axle type": "axle_type",
  "brake type": "brake_type",
  "brake": "brake_type",
  "brake size": "brake_size",
  "brake disc diameter": "brake_disc_diameter",
  "wheel bolt pattern": "bolt_pattern",
  "bolt pattern": "bolt_pattern",
  "bolt circle diameter (pcd)": "pcd",
  "pcd": "pcd",
  "maximum overall length (l1)": "overall_length",
  "maximum overall length": "overall_length",
  "overall length": "overall_length",
  "axle tube shape": "tube_shape",
  "tube shape": "tube_shape",
  "axle tube": "tube_size",
  "tube size": "tube_size",
  "tube wall thickness": "tube_wall_thickness",
  "wheel studs": "stud_size",
  "stud size": "stud_size",
  "inner bearing": "inner_bearing",
  "outer bearing": "outer_bearing",
  "axle weight": "axle_weight",
  "weight": "axle_weight",
};

function cleanLine(raw: string): string {
  return raw.replace(/\r/g, "").replace(/^[-•*]\s+/, "").trim();
}

function stripHeadingMarkdown(raw: string): string {
  return raw.replace(/^#{1,6}\s+/, "").trim();
}

export function normalizeSpecKey(label: string): string {
  const lowered = label.trim().toLowerCase().replace(/\s+/g, " ");
  return KEY_NORMALIZE_MAP[lowered] ?? lowered.replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
}

/**
 * Convert standalone scalar kg/lb or mm/in strings to the visitor's unit system.
 * Compound specs (e.g. "420 × 220 mm", "Ø127 × 14 mm", "10 × 335 mm PCD")
 * stay verbatim so industry nominal designations remain exact.
 */
export function formatDescriptionValue(rawValue: string, system: UnitSystem): string {
  const trimmed = rawValue.trim();
  const massMatch = trimmed.match(SINGLE_MASS_PATTERN);
  if (massMatch) {
    const amount = Number(massMatch[1].replace(/,/g, ""));
    const unit = massMatch[2].toLowerCase();
    if (Number.isFinite(amount)) {
      const isKg = unit.startsWith("kg");
      if (system === "metric") {
        const kg = isKg ? amount : amount * 0.45359237;
        return `${Math.round(kg).toLocaleString("en-US")} kg`;
      }
      const lb = isKg ? amount * 2.20462262 : amount;
      return `${Math.round(lb).toLocaleString("en-US")} lb`;
    }
  }

  const lengthMatch = trimmed.match(SINGLE_LENGTH_PATTERN);
  if (lengthMatch) {
    const amount = Number(lengthMatch[1].replace(/,/g, ""));
    const unit = lengthMatch[2].toLowerCase();
    if (Number.isFinite(amount)) {
      const isMm = unit === "mm";
      if (system === "metric") {
        const mm = isMm ? amount : amount * 25.4;
        const formatted = Number.isInteger(mm)
          ? mm.toLocaleString("en-US")
          : mm.toLocaleString("en-US", { maximumFractionDigits: 1 });
        return `${formatted} mm`;
      }
      const inches = isMm ? amount / 25.4 : amount;
      return `${inches.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 2 })} in`;
    }
  }

  return trimmed;
}

function isConvertibleScalar(value: string): boolean {
  const trimmed = value.trim();
  return SINGLE_MASS_PATTERN.test(trimmed) || SINGLE_LENGTH_PATTERN.test(trimmed);
}

function parseKvLines(lines: string[]): SpecPair[] {
  const pairs: SpecPair[] = [];
  for (const line of lines) {
    const match = line.match(KV_LINE_PATTERN);
    if (!match) return [];
    pairs.push({ label: match[1].trim(), value: match[2].trim() });
  }
  return pairs;
}

function isPipeTable(lines: string[]): boolean {
  if (lines.length < 2) return false;
  const headerCols = lines[0].split("|").map((cell) => cell.trim()).filter(Boolean);
  if (headerCols.length < 2) return false;
  return lines.slice(1).every((line) => {
    const cols = line.split("|").map((cell) => cell.trim()).filter(Boolean);
    return cols.length >= 2;
  });
}

function isBulletList(lines: string[]): boolean {
  return lines.length >= 2 && lines.every((line) => /^[-•*]\s+/.test(line.trim()));
}

function makeShortConfigLabels(
  code: string,
  suffix: string | undefined,
  specs: SpecPair[],
  group?: string,
): { shortLabel: string; subLabel: string; label: string } {
  const findSpec = (...keys: string[]) => {
    for (const key of keys) {
      const found = specs.find((pair) => normalizeSpecKey(pair.label) === key);
      if (found) return found.value;
    }
    return "";
  };

  if (suffix) {
    const beam = findSpec("tube_size", "brake_disc_diameter", "brake_size");
    return {
      shortLabel: suffix.trim(),
      subLabel: beam ? beam.replace(/\s*mm$/i, " mm") : code,
      label: `${code} — ${suffix.trim()}`,
    };
  }

  // Numbered model code like WSAZD13FB03A2CC-1840
  if (!/^configuration\s+\d+$/i.test(code)) {
    const brake = findSpec("brake_size", "brake_disc_diameter");
    const pcd = findSpec("pcd", "bolt_pattern");
    const subParts = [group, brake, pcd ? `PCD ${pcd.replace(/\s*PCD$/i, "")}` : ""].filter(Boolean);
    return {
      shortLabel: code,
      subLabel: subParts.slice(0, 2).join(" · "),
      label: group ? `${code} (${group})` : code,
    };
  }

  // Generic numbered configuration like "Configuration 01" (WS-AXLE-004)
  const brake = findSpec("brake_size", "brake_disc_diameter");
  const pcd = findSpec("pcd", "bolt_pattern");
  const num = code.replace(/^configuration\s+/i, "Config ");
  return {
    shortLabel: num,
    subLabel: [brake, pcd ? `PCD ${pcd.replace(/\s*PCD$/i, "")}` : ""].filter(Boolean).join(" · "),
    label: [code, brake, pcd ? `PCD ${pcd}` : ""].filter(Boolean).join(" · "),
  };
}

function slugId(input: string, index: number): string {
  const base = input.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return base ? `${base}-${index + 1}` : `config-${index + 1}`;
}

/**
 * Parse structured blocks from plain-text or Markdown-like CMS descriptions.
 * Supports single-model specs, numbered configurations/models, pipe tables,
 * feature lists, and ordering notes while gracefully falling back to plain prose.
 */
export function parseProductDescription(rawDescription?: string | null): ParsedProductDescription {
  const empty: ParsedProductDescription = {
    intro: [],
    features: [],
    generalSpecs: [],
    configurations: [],
    notes: [],
    hasConvertibleValues: false,
  };
  if (!rawDescription || !rawDescription.trim()) return empty;

  const rawBlocks = rawDescription
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((block) => block.split("\n").map((line) => line.trim()).filter(Boolean))
    .filter((lines) => lines.length > 0);

  const intro: string[] = [];
  const features: FeatureGroup[] = [];
  const generalSpecs: SpecPair[] = [];
  const configurations: ProductConfiguration[] = [];
  const notes: TextNoteBlock[] = [];

  type SectionMode = "intro" | "features" | "general_specs" | "configs" | "group_config" | "notes";
  let mode: SectionMode = "intro";
  let activeFeatureTitle = "Key Features";
  let activeNoteTitle = "Configuration & Ordering";
  let pendingConfigHeader: { code: string; suffix?: string } | null = null;
  let activeGroupName = "";
  let activeGroupSpecs: SpecPair[] = [];

  const pushNote = (title: string, text: string) => {
    const existing = notes.find((block) => block.title.toLowerCase() === title.toLowerCase());
    if (existing) existing.paragraphs.push(text);
    else notes.push({ title, paragraphs: [text] });
  };

  const pushFeatures = (title: string, items: string[]) => {
    const cleanItems = items.map(cleanLine).filter(Boolean);
    if (!cleanItems.length) return;
    const existing = features.find((group) => group.title.toLowerCase() === title.toLowerCase());
    if (existing) existing.items.push(...cleanItems);
    else features.push({ title, items: cleanItems });
  };

  for (const lines of rawBlocks) {
    const singleLine = lines.length === 1 ? stripHeadingMarkdown(lines[0]) : "";
    const lowerSingle = singleLine.toLowerCase();

    // 1. Check for known section headings (single-line block)
    if (singleLine && !KV_LINE_PATTERN.test(singleLine)) {
      if (FEATURE_HEADINGS.has(lowerSingle)) {
        mode = "features";
        activeFeatureTitle = singleLine;
        pendingConfigHeader = null;
        continue;
      }
      if (GENERAL_SPEC_HEADINGS.has(lowerSingle)) {
        mode = "general_specs";
        pendingConfigHeader = null;
        continue;
      }
      if (CONFIG_SECTION_HEADINGS.has(lowerSingle)) {
        mode = "configs";
        pendingConfigHeader = null;
        continue;
      }
      if (NOTE_HEADINGS.has(lowerSingle)) {
        mode = "notes";
        activeNoteTitle = singleLine;
        pendingConfigHeader = null;
        continue;
      }

      const configMatch = singleLine.match(CONFIG_TITLE_PATTERN);
      if (configMatch) {
        mode = "configs";
        if (configMatch[1]) {
          pendingConfigHeader = {
            code: `Configuration ${configMatch[1]}`,
            suffix: configMatch[2]?.trim(),
          };
        } else {
          pendingConfigHeader = {
            code: configMatch[4].trim(),
          };
        }
        continue;
      }

      const groupMatch = singleLine.match(GROUP_CONFIG_PATTERN);
      if (groupMatch && singleLine.length <= 60) {
        mode = "group_config";
        activeGroupName = groupMatch[1].trim();
        activeGroupSpecs = [];
        pendingConfigHeader = null;
        continue;
      }
    }

    // 2. Check for multi-line block that begins with a configuration or group heading + KV lines
    if (lines.length >= 2) {
      const firstClean = stripHeadingMarkdown(lines[0]);
      const inlineConfigMatch = firstClean.match(CONFIG_TITLE_PATTERN);
      if (inlineConfigMatch) {
        const kv = parseKvLines(lines.slice(1));
        if (kv.length) {
          const code = inlineConfigMatch[1]
            ? `Configuration ${inlineConfigMatch[1]}`
            : inlineConfigMatch[4].trim();
          const suffix = inlineConfigMatch[2]?.trim();
          const labels = makeShortConfigLabels(code, suffix, kv);
          configurations.push({
            id: slugId(labels.label, configurations.length),
            code,
            ...labels,
            specs: kv,
          });
          mode = "configs";
          pendingConfigHeader = null;
          continue;
        }
      }
      const inlineGroupMatch = firstClean.match(GROUP_CONFIG_PATTERN);
      if (inlineGroupMatch && firstClean.length <= 60) {
        activeGroupName = inlineGroupMatch[1].trim();
        activeGroupSpecs = parseKvLines(lines.slice(1));
        mode = "group_config";
        pendingConfigHeader = null;
        continue;
      }
    }

    // 3. Pipe-delimited model table (WS-AXLE-006 pattern)
    if (isPipeTable(lines)) {
      const headers = lines[0].split("|").map((cell) => cell.trim()).filter(Boolean);
      const dataRows = lines.slice(1).filter((line) => !/^\|?[\s:-]+(?:\|[\s:-]+)+\|?$/.test(line));
      for (const row of dataRows) {
        const cols = row.split("|").map((cell) => cell.trim()).filter(Boolean);
        if (cols.length < 2) continue;
        const modelIdx = headers.findIndex((h) => /^model$/i.test(h));
        const code = modelIdx >= 0 && cols[modelIdx] ? cols[modelIdx] : cols[0];
        const rowSpecs: SpecPair[] = [];
        headers.forEach((header, idx) => {
          if (idx === modelIdx || !cols[idx]) return;
          rowSpecs.push({ label: header, value: cols[idx] });
        });
        const inferredGroup = activeGroupName || (
          /^WSD\d+YA/i.test(code) ? "Round tube"
            : /^WSD\d+FB/i.test(code) && configurations.some((c) => c.group === "Round tube") ? "Square tube"
              : ""
        );
        const mergedSpecs = [...activeGroupSpecs, ...rowSpecs];
        const labels = makeShortConfigLabels(code, undefined, mergedSpecs, inferredGroup || undefined);
        configurations.push({
          id: slugId(labels.label, configurations.length),
          code,
          group: inferredGroup || undefined,
          ...labels,
          specs: mergedSpecs,
        });
      }
      continue;
    }

    // 4. Key-value specification blocks
    const kvPairs = parseKvLines(lines);
    if (kvPairs.length >= 2) {
      if (pendingConfigHeader) {
        const labels = makeShortConfigLabels(
          pendingConfigHeader.code,
          pendingConfigHeader.suffix,
          kvPairs,
        );
        configurations.push({
          id: slugId(labels.label, configurations.length),
          code: pendingConfigHeader.code,
          ...labels,
          specs: kvPairs,
        });
        pendingConfigHeader = null;
        continue;
      }
      if (mode === "group_config") {
        activeGroupSpecs = kvPairs;
        continue;
      }
      generalSpecs.push(...kvPairs);
      continue;
    }

    // 5. Bullet lists or feature blocks
    if (isBulletList(lines) || (mode === "features" && lines.length >= 2)) {
      pushFeatures(activeFeatureTitle, lines);
      if (mode === "features") mode = "intro";
      continue;
    }

    // 6. Regular prose paragraphs
    const text = lines.join("\n");
    if (mode === "notes" || (configurations.length > 0 && mode !== "intro")) {
      pushNote(activeNoteTitle, text);
    } else if (mode === "features" && singleLine && singleLine.length < 90 && !singleLine.endsWith(".")) {
      pushFeatures(activeFeatureTitle, [singleLine]);
    } else if (intro.length < 2 && generalSpecs.length === 0 && configurations.length === 0) {
      intro.push(text);
    } else {
      pushNote(activeNoteTitle, text);
    }
  }

  const hasConvertibleValues = [
    ...generalSpecs,
    ...configurations.flatMap((config) => config.specs),
  ].some((pair) => isConvertibleScalar(pair.value));

  return {
    intro,
    features,
    generalSpecs,
    configurations,
    notes,
    hasConvertibleValues,
  };
}

const HIGHLIGHT_PRIORITY = [
  "rated_capacity",
  "brake_disc_diameter",
  "brake_size",
  "tube_size",
  "axle_weight",
  "pcd",
  "stud_size",
  "overall_length",
];

/** Pick up to 4 high-signal highlight metrics for the active configuration. */
export function selectConfigHighlights(config: ProductConfiguration, limit = 4): SpecPair[] {
  const picked: SpecPair[] = [];
  const used = new Set<string>();
  for (const key of HIGHLIGHT_PRIORITY) {
    const match = config.specs.find((pair) => normalizeSpecKey(pair.label) === key);
    if (match && !used.has(key)) {
      picked.push(match);
      used.add(key);
      if (picked.length >= limit) return picked;
    }
  }
  for (const pair of config.specs) {
    const key = normalizeSpecKey(pair.label);
    if (!used.has(key)) {
      picked.push(pair);
      used.add(key);
      if (picked.length >= limit) break;
    }
  }
  return picked;
}

const COMPARE_PRIORITY = [
  "rated_capacity",
  "brake_disc_diameter",
  "brake_size",
  "tube_size",
  "pcd",
  "stud_size",
  "overall_length",
  "axle_weight",
];

/** Select the best 5–6 distinguishing columns for the comparison matrix. */
export function selectComparisonColumns(
  configurations: ProductConfiguration[],
  maxColumns = 6,
): { key: string; label: string }[] {
  if (!configurations.length) return [];
  const keyToLabel = new Map<string, string>();
  const keyValues = new Map<string, Set<string>>();

  for (const config of configurations) {
    for (const pair of config.specs) {
      const key = normalizeSpecKey(pair.label);
      if (!keyToLabel.has(key)) keyToLabel.set(key, pair.label);
      if (!keyValues.has(key)) keyValues.set(key, new Set());
      keyValues.get(key)!.add(pair.value.trim().toLowerCase());
    }
  }

  const orderedKeys: string[] = [];
  const pushIfPresent = (key: string) => {
    if (keyToLabel.has(key) && !orderedKeys.includes(key)) orderedKeys.push(key);
  };

  // First: priority engineering keys that vary across configurations
  for (const key of COMPARE_PRIORITY) {
    if ((keyValues.get(key)?.size ?? 0) > 1) pushIfPresent(key);
  }
  // Second: any other keys that vary across configurations
  for (const [key, values] of keyValues.entries()) {
    if (values.size > 1) pushIfPresent(key);
  }
  // Third: priority keys even if shared, so the table always feels informative
  for (const key of COMPARE_PRIORITY) {
    pushIfPresent(key);
  }
  // Fill remaining slots if still fewer than maxColumns
  for (const key of keyToLabel.keys()) {
    if (orderedKeys.length >= maxColumns) break;
    pushIfPresent(key);
  }

  return orderedKeys.slice(0, maxColumns).map((key) => ({
    key,
    label: keyToLabel.get(key)!,
  }));
}

/** Merge backend structured specs with parsed general specs without duplicates. */
export function mergeTechnicalSpecs(
  backendSpecs: ProductSpec[],
  parsedGeneralSpecs: SpecPair[],
  system: UnitSystem,
): SpecPair[] {
  const merged: SpecPair[] = [];
  const seenKeys = new Set<string>();

  for (const spec of backendSpecs) {
    const val = spec.display?.[system] || spec.display?.imperial || "";
    if (!val) continue;
    const key = normalizeSpecKey(spec.key || spec.label);
    seenKeys.add(key);
    seenKeys.add(normalizeSpecKey(spec.label));
    merged.push({ label: spec.label, value: val });
  }

  for (const pair of parsedGeneralSpecs) {
    const key = normalizeSpecKey(pair.label);
    // Skip Model line since Basic Information already shows Product Model
    if (key === "model" || seenKeys.has(key)) continue;
    seenKeys.add(key);
    merged.push({
      label: pair.label,
      value: formatDescriptionValue(pair.value, system),
    });
  }

  return merged;
}

export function formatConfigSummary(config: ProductConfiguration, system: UnitSystem): string {
  const highlights = selectConfigHighlights(config, 3)
    .map((pair) => `${pair.label}: ${formatDescriptionValue(pair.value, system)}`);
  return highlights.length ? `${config.label} (${highlights.join(", ")})` : config.label;
}
