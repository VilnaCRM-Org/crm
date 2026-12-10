import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const LOCALES = ['en', 'uk'];
const PLURAL = /_(?:zero|one|two|few|many|other)$/;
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

export class CatalogParityChecker {
  constructor(reader) {
    this.reader = reader;
    this.findings = [];
  }

  leaves(value, prefix = '') {
    return Object.entries(value).flatMap(([key, child]) => {
      const name = prefix ? `${prefix}.${key}` : key;
      if (child !== null && typeof child === 'object') return this.leaves(child, name);
      if (typeof child !== 'string' || child.trim() === '') {
        this.findings.push(`${name}: not a non-empty string`);
      }
      return [name.replace(PLURAL, '')];
    });
  }

  locale(dir, locale) {
    const file = path.join(dir, `${locale}.json`);
    const label = this.reader.relative(file);
    if (!existsSync(file)) {
      this.findings.push(`${label}: missing`);
      return new Set();
    }
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    return new Set(this.leaves(parsed));
  }

  catalog(dir) {
    const extra = readdirSync(dir).filter(
      (file) => !LOCALES.map((l) => `${l}.json`).includes(file)
    );
    extra.forEach((file) =>
      this.findings.push(`${this.reader.relative(path.join(dir, file))}: not a required locale`)
    );
    const [en, uk] = LOCALES.map((locale) => this.locale(dir, locale));
    const label = this.reader.relative(dir);
    [...en]
      .filter((key) => !uk.has(key))
      .forEach((key) => this.findings.push(`${label}: ${key} is missing in uk`));
    [...uk]
      .filter((key) => !en.has(key))
      .forEach((key) => this.findings.push(`${label}: ${key} is missing in en`));
    return new Set([...en].filter((key) => uk.has(key)));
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
