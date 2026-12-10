import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { pathToFileURL } from 'node:url';

const SOURCE_EXPORTS = 'config/source-exports.json';
const TEMPLATE = 'config/api-extractor.json';
const REPORTS = 'api';
const REPORT_SUFFIX = '.api.md';
const CODE_TARGET = /^\.\/src\/(.+)\.tsx?$/;
const DATA_TARGET = /^\.\/src\/.+\.json$/;

export class PlatformApiReportLinter {
  constructor(root, local) {
    this.root = root;
    this.local = local;
  }

  sourceExports() {
    return Object.entries(JSON.parse(readFileSync(join(this.root, SOURCE_EXPORTS), 'utf8')));
  }

  unsupportedTargets() {
    return this.sourceExports().flatMap(([key, target]) => this.targetFindings(key, target));
  }

  targetFindings(key, target) {
    if (!CODE_TARGET.test(target) && !DATA_TARGET.test(target)) {
      return [
        `${SOURCE_EXPORTS} maps ${key} to ${target}, which is neither a .ts/.tsx code ` +
          'target nor a .json data target under ./src/',
      ];
    }
    const normalized = posix.normalize(target);
    return normalized.startsWith('src/') && `./${normalized}` === target
      ? []
      : [
          `${SOURCE_EXPORTS} maps ${key} to ${target}, which escapes ./src/ or is not ` +
            `normalized: it normalizes to ./${normalized}`,
        ];
  }

  codeKeys() {
    return this.sourceExports()
      .filter(([, target]) => CODE_TARGET.test(target))
      .map(([key, target]) => ({
        key,
        slug: this.slugOf(key),
        entry: target.replace(CODE_TARGET, 'dist/$1.d.ts'),
      }));
  }

  slugOf(key) {
    return key.slice(2).replaceAll('/', '-');
  }

  committedReports() {
    const folder = join(this.root, REPORTS);
    return existsSync(folder)
      ? readdirSync(folder).filter((file) => file.endsWith(REPORT_SUFFIX))
      : [];
  }

  pairingFindings(keys) {
    const reports = this.committedReports();
    const slugs = new Set(keys.map(({ slug }) => `${slug}${REPORT_SUFFIX}`));
    const unreported = this.local
      ? []
      : keys
          .filter(({ slug }) => !reports.includes(`${slug}${REPORT_SUFFIX}`))
          .map(
            ({ key, slug }) => `code key ${key} has no committed ${REPORTS}/${slug}${REPORT_SUFFIX}`
          );
    const orphans = reports
      .filter((report) => !slugs.has(report))
      .map((report) => `${REPORTS}/${report} names no code key of ${SOURCE_EXPORTS}`);
    return [...unreported, ...orphans];
  }

  async lint() {
    const unsupported = this.unsupportedTargets();
    if (unsupported.length > 0) {
      return unsupported;
    }
    const keys = this.codeKeys();
    if (keys.length === 0) {
      return [`${SOURCE_EXPORTS} holds no code key: the check would pass vacuously`];
    }
    const pairing = this.pairingFindings(keys);
    if (pairing.length > 0) {
      return pairing;
    }
    if (this.local) {
      mkdirSync(join(this.root, REPORTS), { recursive: true });
    }
    const { Extractor, ExtractorConfig } = await import('@microsoft/api-extractor');
    return keys.flatMap((key) => this.extract(key, { Extractor, ExtractorConfig }));
  }

  extract({ key, slug, entry }, { Extractor, ExtractorConfig }) {
    const templatePath = join(this.root, TEMPLATE);
    const configObject = ExtractorConfig.loadFile(templatePath);
    configObject.mainEntryPointFilePath = `<projectFolder>/${entry}`;
    configObject.apiReport = {
      ...configObject.apiReport,
      reportFileName: `${slug}${REPORT_SUFFIX}`,
    };
    try {
      const config = ExtractorConfig.prepare({
        configObject,
        configObjectFullPath: templatePath,
        packageJsonFullPath: join(this.root, 'package.json'),
      });
      const result = Extractor.invoke(config, { localBuild: this.local });
      return result.succeeded
        ? []
        : [
            `the API of ${key} differs from ${REPORTS}/${slug}${REPORT_SUFFIX} or failed to extract`,
          ];
    } catch (error) {
      return [`the API of ${key} could not be extracted: ${error.message}`];
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const local = process.argv.includes('--local');
  const findings = await new PlatformApiReportLinter(process.cwd(), local).lint();
  findings.forEach((finding) => process.stderr.write(`lint-platform-api: ${finding}\n`));
  if (findings.length === 0) {
    process.stdout.write('lint-platform-api: every code key matches its committed API report\n');
  }
  process.exitCode = findings.length === 0 ? 0 : 1;
}
