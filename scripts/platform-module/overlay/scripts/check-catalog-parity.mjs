import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const LOCALES = ['en', 'uk'];
const PLURAL = /^(.+)_(zero|one|two|few|many|other)$/;
const JSON_TOKEN = /"(?:[^"\\]|\\.)*"|[{}[\]:,]/g;
const KEY_SHAPE = '[a-z][a-z0-9_]*(?:\\.[a-z0-9_]+)+';
const CALL = new RegExp(`\\bt\\(\\s*['"](${KEY_SHAPE})['"]`, 'g');
const BOUND = new RegExp(`Key\\b\\s*(?::\\s*string\\s*)?[=:]\\s*['"](${KEY_SHAPE})['"]`, 'g');
const SKIPPED = /\.(?:stories|test|spec)\.tsx?$|\.d\.ts$/;

export class CatalogTreeReader {
  constructor(root) {
    this.root = root;
  }

  walk(dir) {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? this.walk(full) : [full];
    });
  }

  catalogDirs() {
    const files = existsSync(this.root) ? this.walk(this.root) : [];
    const dirs = files
      .map((file) => path.dirname(file))
      .filter((dir) => path.basename(dir) === 'i18n');
    return [...new Set(dirs)].sort();
  }

  sources() {
    return this.walk(this.root).filter((file) => /\.tsx?$/.test(file) && !SKIPPED.test(file));
  }

  relative(file) {
    return path.relative(this.root, file);
  }
}

export class JsonDuplicateKeyDetector {
  duplicates(text) {
    const tokens = text.match(JSON_TOKEN) ?? [];
    const frames = [];
    const found = [];
    let pending = '';
    tokens.forEach((token, index) => {
      if (token === '{' || token === '[') {
        const parent = frames.at(-1)?.path ?? [];
        frames.push({ keys: new Set(), path: pending ? [...parent, pending] : parent });
        pending = '';
      } else if (token === '}' || token === ']' || token === ',') {
        if (token !== ',') frames.pop();
        pending = '';
      } else if (token.startsWith('"') && tokens[index + 1] === ':') {
        pending = this.record(frames.at(-1), JSON.parse(token), found);
      }
    });
    return found;
  }

  record(frame, key, found) {
    if (frame.keys.has(key)) found.push([...frame.path, key].join('.'));
    frame.keys.add(key);
    return key;
  }
}

export class CatalogParityChecker {
  constructor(reader) {
    this.reader = reader;
    this.detector = new JsonDuplicateKeyDetector();
    this.findings = [];
  }

  leaves(value, prefix = '') {
    return Object.entries(value).flatMap(([key, child]) => {
      const name = prefix ? `${prefix}.${key}` : key;
      if (child !== null && typeof child === 'object') return this.leaves(child, name);
      if (typeof child !== 'string' || child.trim() === '') {
        this.findings.push(`${name}: not a non-empty string`);
      }
      return [name];
    });
  }

  locale(dir, locale) {
    const file = path.join(dir, `${locale}.json`);
    const label = this.reader.relative(file);
    if (!existsSync(file)) {
      this.findings.push(`${label}: missing`);
      return new Set();
    }
    const text = readFileSync(file, 'utf8');
    const parsed = JSON.parse(text);
    this.detector
      .duplicates(text)
      .forEach((key) => this.findings.push(`${label}: ${key} is declared more than once`));
    return new Set(this.leaves(parsed));
  }

  pluralBases(locales) {
    const categories = new Map();
    locales
      .flatMap((keys) => [...keys])
      .map((key) => PLURAL.exec(key))
      .filter((match) => match !== null)
      .forEach(([, base, category]) =>
        categories.set(base, new Set([...(categories.get(base) ?? []), category]))
      );
    return new Set([...categories].filter(([, found]) => found.size > 1).map(([base]) => base));
  }

  family(key, bases) {
    const match = PLURAL.exec(key);
    return match !== null && bases.has(match[1]) ? match[1] : key;
  }

  pluralFindings(label, locale, keys, bases) {
    const required = new Intl.PluralRules(locale).resolvedOptions().pluralCategories;
    [...bases]
      .filter((base) => [...keys].some((key) => this.family(key, bases) === base))
      .forEach((base) => {
        const missing = required.filter((category) => !keys.has(`${base}_${category}`));
        if (missing.length > 0) {
          this.findings.push(
            `${label}: ${base} lacks the ${locale} plural forms ${missing.join(', ')}`
          );
        }
      });
  }

  catalog(dir) {
    const extra = readdirSync(dir).filter(
      (file) => !LOCALES.map((l) => `${l}.json`).includes(file)
    );
    extra.forEach((file) =>
      this.findings.push(`${this.reader.relative(path.join(dir, file))}: not a required locale`)
    );
    const locales = LOCALES.map((locale) => this.locale(dir, locale));
    const label = this.reader.relative(dir);
    const bases = this.pluralBases(locales);
    LOCALES.forEach((locale, index) => this.pluralFindings(label, locale, locales[index], bases));
    const [en, uk] = locales.map(
      (keys) => new Set([...keys].map((key) => this.family(key, bases)))
    );
    [...en]
      .filter((key) => !uk.has(key))
      .forEach((key) => this.findings.push(`${label}: ${key} is missing in uk`));
    [...uk]
      .filter((key) => !en.has(key))
      .forEach((key) => this.findings.push(`${label}: ${key} is missing in en`));
    return new Set([
      ...[...en].filter((key) => uk.has(key)),
      ...locales.flatMap((keys) => [...keys]),
    ]);
  }

  usedKeys(namespaces) {
    return this.reader.sources().flatMap((file) => {
      const text = readFileSync(file, 'utf8');
      const keys = [...text.matchAll(CALL), ...text.matchAll(BOUND)].map((match) => match[1]);
      return keys
        .filter((key) => namespaces.has(key.split('.')[0]))
        .map((key) => ({ file: this.reader.relative(file), key }));
    });
  }

  check() {
    const dirs = this.reader.catalogDirs();
    if (dirs.length === 0) return ['no i18n catalog found'];
    const known = new Set(dirs.flatMap((dir) => [...this.catalog(dir)]));
    const namespaces = new Set([...known].map((key) => key.split('.')[0]));
    const used = this.usedKeys(namespaces);
    used
      .filter(({ key }) => !known.has(key))
      .forEach(({ file, key }) => this.findings.push(`${file}: ${key} resolves in neither locale`));
    if (used.length === 0) this.findings.push('no translation key is used; the scan is vacuous');
    return this.findings;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const root = path.resolve(process.argv[2] ?? 'src');
  const findings = new CatalogParityChecker(new CatalogTreeReader(root)).check();
  findings.forEach((finding) => process.stderr.write(`check-catalog-parity: ${finding}\n`));
  if (findings.length === 0)
    process.stdout.write('check-catalog-parity: every catalog holds en/uk parity\n');
  process.exitCode = findings.length > 0 ? 1 : 0;
}
