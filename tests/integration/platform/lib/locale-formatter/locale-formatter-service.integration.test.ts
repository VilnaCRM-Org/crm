import 'reflect-metadata';

import localeFormatterCore from '@/platform/lib/locale-formatter/locale-formatter-core';
import LOCALE_FORMATTER_TOKENS from '@/platform/lib/locale-formatter/tokens';
import type {
  LanguageSource,
  LocaleFormatter,
} from '@/platform/types/locale-formatter/locale-formatter';

import container from '../../helpers/platform-test-container';

const JANUARY_15_2026_13_45 = new Date(2026, 0, 15, 13, 45);

describe('locale formatter service (integration)', () => {
  const ORIGINAL_ENV = { ...process.env };
  const service = container.resolve<LocaleFormatter>(
    LOCALE_FORMATTER_TOKENS.LocaleFormatterService
  );

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    localeFormatterCore.bindLanguageSource(null);
  });

  it('resolves a singleton through the platform DI container', () => {
    expect(container.resolve(LOCALE_FORMATTER_TOKENS.LocaleFormatterService)).toBe(service);
  });

  it('falls back to the environment main language while no language source is bound', () => {
    delete process.env.REACT_APP_MAIN_LANGUAGE;
    expect(service.currency(1234.5)).toBe('1\u00A0234,50\u00A0₴');

    process.env.REACT_APP_MAIN_LANGUAGE = 'en';
    expect(service.number(1234.5)).toBe('1,234.5');
  });

  it('prefers the bound language source over the environment main language', () => {
    const languageSource: LanguageSource = { language: 'en' };
    localeFormatterCore.bindLanguageSource(languageSource);
    process.env.REACT_APP_MAIN_LANGUAGE = 'uk';

    expect(service.currency(1234.5)).toBe('₴1,234.50');

    languageSource.language = 'uk';
    expect(service.currency(1234.5)).toBe('1\u00A0234,50\u00A0₴');
  });

  it('honors an explicit locale override across every formatter', () => {
    expect(service.date(JANUARY_15_2026_13_45, 'uk')).toBe('15 січ. 2026 р.');
    expect(service.dateTime(JANUARY_15_2026_13_45, 'uk')).toBe('15 січ. 2026 р., 13:45');
    expect(service.number(1234.5, 'uk')).toBe('1\u00A0234,5');
    expect(service.currency(1234.5, 'USD', 'uk')).toBe('1\u00A0234,50\u00A0$');
    expect(service.percent(0.1234, 'uk')).toBe('12,3%');
    expect(service.relativeTime(-2, 'day', 'uk')).toBe('позавчора');
  });

  it('serves repeated calls from the cached formatter instances', () => {
    expect(service.percent(0.1234, 'en')).toBe('12.3%');
    expect(service.percent(0.5, 'en')).toBe('50%');
  });
});
