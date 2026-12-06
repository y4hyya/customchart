/**
 * Reads every option the library declares from its typings and writes
 * src/registry/generated/options.json: path, declaring interface (for the docs link), JSDoc
 * description, @defaultValue text and a type the UI can pick a control for.
 *
 * Run after upgrading lightweight-charts: `npm run extract-options`.
 * Needs the classic compiler API, which is why TypeScript stays on 6.x (see docs/DECISIONS.md).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import ts from 'typescript';

import type { ExtractedOption, ExtractedType, OptionsFile } from '../src/registry/extracted.ts';

const TYPINGS = fileURLToPath(
  new URL('../node_modules/lightweight-charts/dist/typings.d.ts', import.meta.url),
);
const PACKAGE = fileURLToPath(
  new URL('../node_modules/lightweight-charts/package.json', import.meta.url),
);
const OUTPUT = fileURLToPath(new URL('../src/registry/generated/options.json', import.meta.url));

const program = ts.createProgram([TYPINGS], { strict: true, noEmit: true, skipLibCheck: true });
const checker = program.getTypeChecker();
const sourceFile = program.getSourceFile(TYPINGS);
if (!sourceFile) throw new Error(`Cannot read ${TYPINGS}`);
const moduleSymbol = checker.getSymbolAtLocation(sourceFile);
if (!moduleSymbol) throw new Error('The typings are not a module');
const exportsByName = new Map(checker.getExportsOfModule(moduleSymbol).map((s) => [s.name, s]));

function exportedType(name: string): ts.Type {
  const symbol = exportsByName.get(name);
  if (!symbol) throw new Error(`lightweight-charts no longer exports ${name}`);
  return checker.getDeclaredTypeOfSymbol(symbol);
}

function isFunction(type: ts.Type): boolean {
  return checker.getSignaturesOfType(type, ts.SignatureKind.Call).length > 0;
}

function isBooleanLike(type: ts.Type): boolean {
  return (type.flags & (ts.TypeFlags.Boolean | ts.TypeFlags.BooleanLiteral)) !== 0;
}

/** The object type to descend into, if this option is a group of options rather than a leaf. */
function optionGroup(type: ts.Type): ts.Type | undefined {
  const isGroup = (candidate: ts.Type) =>
    (candidate.flags & ts.TypeFlags.Object) !== 0 &&
    !isFunction(candidate) &&
    !checker.isArrayType(candidate) &&
    !checker.isTupleType(candidate);
  if (isGroup(type)) return type;
  // `handleScroll: DeepPartial<HandleScrollOptions> | boolean` is a group with a shorthand.
  if (type.isUnion()) {
    const groups = type.types.filter(isGroup);
    const rest = type.types.filter((member) => !isGroup(member));
    if (groups.length === 1 && rest.every(isBooleanLike)) return groups[0];
  }
  return undefined;
}

function classify(type: ts.Type): ExtractedType {
  const symbol = type.aliasSymbol ?? type.getSymbol();
  if (symbol && (symbol.flags & ts.SymbolFlags.Enum) !== 0)
    return { kind: 'enum', name: symbol.name };
  if (isBooleanLike(type) || (type.isUnion() && type.types.every(isBooleanLike))) {
    return { kind: 'boolean' };
  }
  if ((type.flags & ts.TypeFlags.Number) !== 0) return { kind: 'number' };
  if ((type.flags & ts.TypeFlags.String) !== 0) return { kind: 'string' };
  const members = type.isUnion() ? type.types : [type];
  if (members.every((member) => member.isStringLiteral() || member.isNumberLiteral())) {
    return {
      kind: 'literal',
      values: members.map((member) => (member as ts.LiteralType).value as string | number),
    };
  }
  const text = checker.typeToString(type);
  if (isFunction(type)) return { kind: 'function', text };
  if (checker.isArrayType(type)) return { kind: 'array', text };
  if (type.isUnion()) return { kind: 'union', text };
  return { kind: 'other', text };
}

function jsDocTag(symbol: ts.Symbol, name: string): string | undefined {
  const tag = symbol.getJsDocTags(checker).find((item) => item.name === name);
  return tag ? ts.displayPartsToString(tag.text).trim() : undefined;
}

function declaringInterface(symbol: ts.Symbol): string {
  const declaration = symbol.valueDeclaration ?? symbol.declarations?.[0];
  const parent = declaration?.parent;
  if (parent && (ts.isInterfaceDeclaration(parent) || ts.isTypeAliasDeclaration(parent))) {
    return parent.name.text;
  }
  throw new Error(`Cannot find where ${symbol.name} is declared`);
}

function collect(type: ts.Type, prefix = '', out: ExtractedOption[] = []): ExtractedOption[] {
  for (const property of checker.getPropertiesOfType(type)) {
    const path = prefix ? `${prefix}.${property.name}` : property.name;
    const propertyType = checker.getNonNullableType(checker.getTypeOfSymbol(property));
    const group = optionGroup(propertyType);
    if (group) {
      collect(group, path, out);
      continue;
    }
    const option: ExtractedOption = {
      path,
      interface: declaringInterface(property),
      property: property.name,
      description: ts.displayPartsToString(property.getDocumentationComment(checker)).trim(),
      type: classify(propertyType),
      optional: (property.flags & ts.SymbolFlags.Optional) !== 0,
    };
    const defaultValue = jsDocTag(property, 'defaultValue');
    if (defaultValue !== undefined) option.defaultValue = defaultValue;
    const deprecated = jsDocTag(property, 'deprecated');
    if (deprecated !== undefined) option.deprecated = deprecated;
    out.push(option);
  }
  return out;
}

const SERIES_OPTIONS = {
  Candlestick: 'CandlestickSeriesOptions',
  Bar: 'BarSeriesOptions',
  Line: 'LineSeriesOptions',
  Area: 'AreaSeriesOptions',
  Baseline: 'BaselineSeriesOptions',
  Histogram: 'HistogramSeriesOptions',
} as const;

const packageJson = JSON.parse(readFileSync(PACKAGE, 'utf8')) as { version: string };

const file: OptionsFile = {
  libVersion: packageJson.version,
  chart: collect(exportedType('TimeChartOptions')),
  series: Object.fromEntries(
    Object.entries(SERIES_OPTIONS).map(([type, name]) => [type, collect(exportedType(name))]),
  ) as OptionsFile['series'],
  priceScale: collect(exportedType('PriceScaleOptions')),
  priceLine: collect(exportedType('PriceLineOptions')),
  textWatermark: collect(exportedType('TextWatermarkOptions')),
  textWatermarkLine: collect(exportedType('TextWatermarkLineOptions')),
  seriesMarkers: collect(exportedType('SeriesMarkersOptions')),
  seriesMarker: collect(exportedType('SeriesMarkerBase')),
};

writeFileSync(OUTPUT, `${JSON.stringify(file, null, 2)}\n`);
const count = file.chart.length + Object.values(file.series).flat().length;
console.log(`Wrote ${String(count)} chart and series options for v${file.libVersion} to ${OUTPUT}`);
