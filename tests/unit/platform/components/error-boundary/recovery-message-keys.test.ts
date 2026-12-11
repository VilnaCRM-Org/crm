import errorBoundaryEn from '@/platform/components/error-boundary/i18n/en.json';
import errorBoundaryUk from '@/platform/components/error-boundary/i18n/uk.json';
import { RECOVERIES } from '@vilnacrm/platform-module/reliability/recovery-strategy-detector';

type Catalog = Record<string, unknown>;

const CATALOGS: Readonly<Record<'en' | 'uk', Catalog>> = {
  en: errorBoundaryEn,
  uk: errorBoundaryUk,
};

const EMITTED_KEYS = [
  'error_boundary.retryable',
  'error_boundary.unrecoverable',
  'error_boundary.chunk_load',
  'error_boundary.route',
  'error_boundary.unexpected',
];

const resolveKey = (catalog: Catalog, key: string): unknown =>
  key
    .split('.')
    .reduce<unknown>(
      (node, segment) =>
        typeof node === 'object' && node !== null ? (node as Catalog)[segment] : undefined,
      catalog
    );

const unresolvedKeys = (locale: string, catalog: Catalog): string[] =>
  Object.values(RECOVERIES)
    .map((recovery) => recovery.messageKey)
    .filter((key) => {
      const value = resolveKey(catalog, key);
      return typeof value !== 'string' || value.trim() === '';
    })
    .map((key) => `${locale}: ${key}`);

describe('recovery message keys resolve in the platform error-boundary catalogs', () => {
  it('enumerates every messageKey the detector can emit', () => {
    expect(Object.values(RECOVERIES).map((recovery) => recovery.messageKey)).toEqual(EMITTED_KEYS);
  });

  it.each(Object.entries(CATALOGS))(
    'resolves every emitted key in the %s catalog',
    (locale, catalog) => {
      expect(unresolvedKeys(locale, catalog)).toEqual([]);
    }
  );

  it('fails a uk catalog copy without error_boundary.route, naming the key', () => {
    const { route: _route, ...rest } = errorBoundaryUk.error_boundary;

    expect(unresolvedKeys('uk', { error_boundary: rest })).toEqual(['uk: error_boundary.route']);
  });

  it('fails an en catalog copy whose key holds only whitespace', () => {
    const copy = { error_boundary: { ...errorBoundaryEn.error_boundary, chunk_load: '  ' } };

    expect(unresolvedKeys('en', copy)).toEqual(['en: error_boundary.chunk_load']);
  });
});
