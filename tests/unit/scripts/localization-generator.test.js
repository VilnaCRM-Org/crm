const fs = require('fs');
const path = require('path');
const LocalizationGenerator = require('../../../scripts/localization-generator');

jest.mock('fs');

const directoryEntry = (name, isDir) => ({
  name,
  isDirectory: () => isDir,
  isFile: () => !isDir,
});

const mockReaddirWithStructure = (structure) => {
  fs.readdirSync.mockImplementation((dir, options) => {
    const entries = structure[dir] || [];
    return options?.withFileTypes ? entries : entries.map((entry) => entry.name);
  });
};

describe('LocalizationGenerator', () => {
  let generator;
  let mockFs;

  const defaultConfig = {
    i18nFolderName: 'i18n',
    modulesPath: 'src',
    localizationFile: 'localization.json',
  };

  beforeEach(() => {
    jest.clearAllMocks();

    mockFs = {
      readdirSync: jest.fn(),
      existsSync: jest.fn(),
      readFileSync: jest.fn(),
      mkdirSync: jest.fn(),
      writeFileSync: jest.fn(),
    };

    Object.assign(fs, mockFs);

    generator = new LocalizationGenerator(defaultConfig);
  });

  describe('constructor', () => {
    it('should initialize with default values', () => {
      const defaultGenerator = new LocalizationGenerator();

      expect(defaultGenerator.i18nFolderName).toBe('i18n');
      expect(defaultGenerator.modulesPath).toBe('src');
      expect(defaultGenerator.localizationFile).toBe('localization.json');
      expect(defaultGenerator.pathToWriteLocalization).toBe('src/i18n');
    });

    it('should initialize with custom values', () => {
      const customGenerator = new LocalizationGenerator({
        i18nFolderName: 'custom-i18n',
        modulesPath: 'custom/modules',
        localizationFile: 'custom.json',
        outputPath: 'custom/out',
        requiredLocales: ['de'],
        lazyCatalogs: [],
      });

      expect(customGenerator.i18nFolderName).toBe('custom-i18n');
      expect(customGenerator.modulesPath).toBe('custom/modules');
      expect(customGenerator.localizationFile).toBe('custom.json');
      expect(customGenerator.pathToWriteLocalization).toBe('custom/out');
      expect(customGenerator.requiredLocales).toEqual(['de']);
      expect([...customGenerator.lazyCatalogDirs]).toEqual([]);
    });
  });

  describe('getFeaturePaths', () => {
    it('should find i18n folders recursively in module structure', () => {
      fs.existsSync.mockReturnValue(true);
      const mockStructure = {
        src: [directoryEntry('modules', true)],
        'src/modules': [
          directoryEntry('feature1', true),
          directoryEntry('feature2', true),
          directoryEntry('feature3', true),
        ],
        'src/modules/feature1': [directoryEntry('i18n', true)],
        'src/modules/feature2': [directoryEntry('subfeature', true)],
        'src/modules/feature2/subfeature': [directoryEntry('i18n', true)],
        'src/modules/feature3': [directoryEntry('nested', true)],
        'src/modules/feature3/nested': [directoryEntry('deeper', true)],
        'src/modules/feature3/nested/deeper': [directoryEntry('i18n', true)],
      };
      mockReaddirWithStructure(mockStructure);
      const result = generator.getFeaturePaths();
      expect(result.sort()).toEqual(
        [
          path.join('src', 'modules', 'feature1', 'i18n'),
          path.join('src', 'modules', 'feature2', 'subfeature', 'i18n'),
          path.join('src', 'modules', 'feature3', 'nested', 'deeper', 'i18n'),
        ].sort()
      );
    });

    it('reads the platform catalogs from the folders the package exports (Story 2.22)', () => {
      fs.existsSync.mockReturnValue(true);
      mockReaddirWithStructure({
        src: [directoryEntry('platform', true)],
        'src/platform': [directoryEntry('ui', true), directoryEntry('package.json', false)],
        'src/platform/ui': [
          directoryEntry('error-boundary', true),
          directoryEntry('route-fallback', true),
          directoryEntry('ui-footer', true),
        ],
        'src/platform/ui/error-boundary': [directoryEntry('i18n', true)],
        'src/platform/ui/route-fallback': [directoryEntry('i18n', true)],
        'src/platform/ui/ui-footer': [directoryEntry('i18n', true)],
      });

      expect(generator.getFeaturePaths().sort()).toEqual(
        ['error-boundary', 'route-fallback', 'ui-footer'].map((seam) =>
          path.join('src', 'platform', 'ui', seam, 'i18n')
        )
      );
    });

    it('should return empty array when no i18n folders exist', () => {
      const mockDirectoryStructure = {
        'src/modules': [directoryEntry('feature1', true), directoryEntry('feature2', true)],
        'src/modules/feature1': [directoryEntry('config.json', false)],
        'src/modules/feature2': [directoryEntry('data.txt', false)],
      };

      mockReaddirWithStructure(mockDirectoryStructure);

      const result = generator.getFeaturePaths();

      expect(result).toEqual([]);
    });

    it('should handle mixed file and directory entries', () => {
      const mockDirectoryStructure = {
        src: [directoryEntry('modules', true)],
        'src/modules': [
          directoryEntry('feature1', true),
          directoryEntry('README.md', false),
          directoryEntry('i18n', true),
        ],
        'src/modules/feature1': [directoryEntry('somefile.txt', false)],
      };
      fs.existsSync.mockImplementation((dir) => true);
      mockReaddirWithStructure(mockDirectoryStructure);
      const result = generator.getFeaturePaths();
      expect(result).toEqual([path.join('src', 'modules', 'i18n')]);
    });

    it('should handle empty directory', () => {
      mockFs.readdirSync.mockReturnValue([]);

      const result = generator.getFeaturePaths();

      expect(result).toEqual([]);
    });

    it('should ignore the output localization directory when walking modules', () => {
      fs.existsSync.mockReturnValue(true);
      const structure = {
        src: [directoryEntry('i18n', true), directoryEntry('modules', true)],
        'src/modules': [directoryEntry('feature', true)],
        'src/modules/feature': [directoryEntry('i18n', true)],
      };
      mockReaddirWithStructure(structure);

      const result = generator.getFeaturePaths();

      expect(result).toEqual([path.join('src', 'modules', 'feature', 'i18n')]);
    });

    it('should skip a catalog folder declared lazy so it never joins the merged catalog', () => {
      fs.existsSync.mockReturnValue(true);
      const lazyGenerator = new LocalizationGenerator({
        outputPath: 'src/i18n',
        requiredLocales: ['en', 'uk'],
        lazyCatalogs: ['modules/recovery/i18n'],
      });
      mockReaddirWithStructure({
        src: [directoryEntry('modules', true)],
        'src/modules': [directoryEntry('feature', true), directoryEntry('recovery', true)],
        'src/modules/feature': [directoryEntry('i18n', true)],
        'src/modules/recovery': [directoryEntry('i18n', true)],
      });

      const result = lazyGenerator.getFeaturePaths();

      expect(result).toEqual([path.join('src', 'modules', 'feature', 'i18n')]);
    });

    it('should read the lazy catalog folders from the repository policy by default', () => {
      const policy = jest.requireActual('../../../config/i18n-catalog-policy.json');

      const defaultGenerator = new LocalizationGenerator();

      expect([...defaultGenerator.lazyCatalogDirs]).toEqual(
        policy.lazyCatalogs.map((entry) => path.resolve('src', entry.catalog))
      );
      expect(policy.lazyCatalogs.map((entry) => entry.catalog)).toEqual([
        'modules/user/features/auth/routes/recovery-catalog/i18n',
        'modules/user/features/auth/routes/email-token-catalog/i18n',
        'modules/user/components/ui-password-policy-rules/i18n',
        'modules/user/features/settings/i18n',
        'components/ui-app-shell/i18n',
        'components/coming-soon/i18n',
        'modules/user/features/settings/components/user-menu/i18n',
        'modules/user/features/auth/routes/two-factor-catalog/i18n',
        'modules/user/features/auth/components/recovery-codes-notice/i18n',
        'modules/notifications/features/notifications/i18n',
        'modules/notifications/features/notifications/components/ui-notification-content/i18n',
      ]);
    });
  });

  describe('getLocalizationFromFolder', () => {
    it('should read and parse JSON localization files', () => {
      const folderPath = 'test/path/i18n';

      mockFs.existsSync.mockReturnValue(true);
      mockFs.readdirSync.mockReturnValue([
        { name: 'en.json', isFile: () => true },
        { name: 'de.json', isFile: () => true },
        { name: 'fr.json', isFile: () => true },
        { name: 'README.md', isFile: () => true }, // Should be ignored
      ]);

      const mockFileContents = {
        'en.json': JSON.stringify({ hello: 'Hello', welcome: 'Welcome' }),
        'de.json': JSON.stringify({ hello: 'Hallo', goodbye: 'Auf Wiedersehen' }),
        'fr.json': JSON.stringify({ hello: 'Bonjour' }),
      };

      mockFs.readFileSync.mockImplementation((filePath) => {
        const fileName = path.basename(filePath);
        return mockFileContents[fileName] || '';
      });

      const result = generator.getLocalizationFromFolder(folderPath);

      expect(result).toEqual({
        en: { translation: { hello: 'Hello', welcome: 'Welcome' } },
        de: { translation: { hello: 'Hallo', goodbye: 'Auf Wiedersehen' } },
        fr: { translation: { hello: 'Bonjour' } },
      });
    });

    it('should return empty object when folder does not exist', () => {
      mockFs.existsSync.mockReturnValue(false);

      const result = generator.getLocalizationFromFolder('nonexistent/path');

      expect(result).toEqual({});
      expect(mockFs.readdirSync).not.toHaveBeenCalled();
    });

    it('should handle empty i18n folder', () => {
      mockFs.existsSync.mockReturnValue(true);
      mockFs.readdirSync.mockReturnValue([]);

      const result = generator.getLocalizationFromFolder('empty/i18n');

      expect(result).toEqual({});
    });

    it('should ignore non-JSON files', () => {
      mockFs.existsSync.mockReturnValue(true);
      mockFs.readdirSync.mockReturnValue([
        { name: 'en.json', isFile: () => true },
        { name: 'config.js', isFile: () => true },
        { name: 'README.md', isFile: () => true },
        { name: 'styles.css', isFile: () => true },
      ]);

      mockFs.readFileSync.mockReturnValue(JSON.stringify({ test: 'value' }));

      const result = generator.getLocalizationFromFolder('test/i18n');

      expect(result).toEqual({
        en: { translation: { test: 'value' } },
      });
      expect(mockFs.readFileSync).toHaveBeenCalledTimes(1);
    });

    it('should handle invalid JSON gracefully', () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
      const invalidJson = 'invalid json content';
      let parseMessage = '';
      try {
        JSON.parse(invalidJson);
      } catch (error) {
        parseMessage = error.message;
      }

      mockFs.existsSync.mockReturnValue(true);
      mockFs.readdirSync.mockReturnValue([
        { name: 'en.json', isFile: () => true },
        { name: 'de.json', isFile: () => true },
      ]);

      mockFs.readFileSync.mockImplementation((filePath) => {
        if (filePath.endsWith('en.json')) {
          return JSON.stringify({ valid: 'json' });
        }
        return invalidJson;
      });

      const result = generator.getLocalizationFromFolder('test/i18n');

      expect(warnSpy).toHaveBeenCalledWith(
        `Skipping invalid JSON: ${path.join('test/i18n', 'de.json')} - ${parseMessage}`
      );
      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(result).toEqual({
        en: { translation: { valid: 'json' } },
      });
    });

    it('should ignore the output localization file to prevent circular reading', () => {
      mockFs.existsSync.mockReturnValue(true);
      mockFs.readdirSync.mockReturnValue([
        { name: 'en.json', isFile: () => true },
        { name: generator.localizationFile, isFile: () => true },
        { name: 'de.json', isFile: () => true },
      ]);

      mockFs.readFileSync.mockImplementation((filePath) => {
        const fileName = path.basename(filePath);
        const mockFileContents = {
          'en.json': JSON.stringify({ hello: 'Hello' }),
          'de.json': JSON.stringify({ hello: 'Hallo' }),
          [generator.localizationFile]: JSON.stringify({ should: 'be ignored' }),
        };
        return mockFileContents[fileName] || '';
      });

      const result = generator.getLocalizationFromFolder('test/i18n');

      expect(result).toEqual({
        en: { translation: { hello: 'Hello' } },
        de: { translation: { hello: 'Hallo' } },
      });
      // Verify that the localization file was not read
      expect(mockFs.readFileSync).toHaveBeenCalledTimes(2); // Only en.json and de.json
    });
  });

  describe('deepMerge', () => {
    it('should deeply merge nested objects', () => {
      const target = {
        user: { name: 'John', settings: { theme: 'dark' } },
        app: { version: '1.0' },
      };
      const source = {
        user: { age: 30, settings: { language: 'en' } },
        features: { new: true },
      };

      const result = generator.deepMerge(target, source);

      expect(result).toEqual({
        user: {
          name: 'John',
          age: 30,
          settings: { theme: 'dark', language: 'en' },
        },
        app: { version: '1.0' },
        features: { new: true },
      });
    });

    it('should overwrite primitive values', () => {
      const target = { name: 'John', age: 25, active: true };
      const source = { name: 'Jane', age: 30 };

      const result = generator.deepMerge(target, source);

      expect(result).toEqual({
        name: 'Jane',
        age: 30,
        active: true,
      });
    });

    it('should handle empty objects', () => {
      const target = {};
      const source = {};

      const result = generator.deepMerge(target, source);

      expect(result).toEqual({});
    });

    it('should handle null and undefined values', () => {
      const target = { name: 'John', value: null };
      const source = { age: undefined, value: 'new' };

      const result = generator.deepMerge(target, source);

      expect(result).toEqual({
        name: 'John',
        age: undefined,
        value: 'new',
      });
    });

    it('should skip __proto__ and constructor keys for security', () => {
      const target = { safe: 'value' };
      const source = {
        __proto__: { malicious: true },
        constructor: 'dangerous',
        safeKey: 'safe value',
      };

      const result = generator.deepMerge(target, source);

      expect(result).toEqual({
        safe: 'value',
        safeKey: 'safe value',
      });

      // Verify security properties are not present
      expect(Object.prototype.hasOwnProperty.call(result, '__proto__')).toBe(false);
      expect(Object.prototype.hasOwnProperty.call(result, 'constructor')).toBe(false);
    });

    it('should handle arrays as primitive values', () => {
      const target = { items: [1, 2, 3] };
      const source = { items: [4, 5, 6] };

      const result = generator.deepMerge(target, source);

      expect(result).toEqual({
        items: [4, 5, 6],
      });
    });

    it('should skip prototype keys for safety', () => {
      const target = {};
      const source = { prototype: { bad: true }, safe: true };

      const result = generator.deepMerge(target, source);

      expect(result).toEqual({ safe: true });
      expect(Object.prototype).not.toHaveProperty('bad');
    });

    it('should return empty object when called without arguments', () => {
      const result = generator.deepMerge();

      expect(result).toEqual({});
    });
  });

  describe('validateRequiredLocales', () => {
    it('does not warn when all required locales are present', () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
      try {
        mockFs.existsSync.mockReturnValue(true);
        mockFs.readdirSync.mockReturnValue([
          { name: 'en.json', isFile: () => true },
          { name: 'uk.json', isFile: () => true },
        ]);

        generator.validateRequiredLocales(['feature/i18n']);

        expect(warnSpy).not.toHaveBeenCalled();
      } finally {
        warnSpy.mockRestore();
      }
    });

    it('warns once listing all features missing a required locale', () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
      try {
        mockFs.existsSync.mockReturnValue(true);
        mockFs.readdirSync.mockImplementation((dir) => {
          if (dir === 'feature1/i18n') {
            return [{ name: 'uk.json', isFile: () => true }];
          }
          return [
            { name: 'en.json', isFile: () => true },
            { name: 'uk.json', isFile: () => true },
          ];
        });

        generator.validateRequiredLocales(['feature1/i18n', 'feature2/i18n']);

        expect(warnSpy).toHaveBeenCalledTimes(1);
        expect(warnSpy.mock.calls[0][0]).toContain('feature1/i18n: missing en');
        expect(warnSpy.mock.calls[0][0]).not.toContain('feature2/i18n');
      } finally {
        warnSpy.mockRestore();
      }
    });

    it('skips folders that do not exist', () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
      try {
        mockFs.existsSync.mockReturnValue(false);

        generator.validateRequiredLocales(['ghost/i18n']);

        expect(mockFs.readdirSync).not.toHaveBeenCalled();
        expect(warnSpy).not.toHaveBeenCalled();
      } finally {
        warnSpy.mockRestore();
      }
    });

    it('ignores the output localization file when checking required locales', () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
      try {
        mockFs.existsSync.mockReturnValue(true);
        mockFs.readdirSync.mockReturnValue([
          { name: 'en.json', isFile: () => true },
          { name: 'uk.json', isFile: () => true },
          { name: generator.localizationFile, isFile: () => true },
        ]);

        generator.validateRequiredLocales(['feature/i18n']);

        expect(warnSpy).not.toHaveBeenCalled();
      } finally {
        warnSpy.mockRestore();
      }
    });
  });

  describe('writeLocalizationFile', () => {
    it('should create directory and write file', () => {
      const fileContent = JSON.stringify({ test: 'data' });
      const filePath = 'src/i18n/localization.json';

      generator.writeLocalizationFile(fileContent, filePath);

      expect(mockFs.mkdirSync).toHaveBeenCalledWith('src/i18n', { recursive: true });
      expect(mockFs.writeFileSync).toHaveBeenCalledWith(filePath, fileContent, {
        encoding: 'utf8',
        mode: 0o644,
      });
    });

    it('should handle nested directory creation', () => {
      const fileContent = 'test content';
      const filePath = 'deeply/nested/path/file.json';

      generator.writeLocalizationFile(fileContent, filePath);

      expect(mockFs.mkdirSync).toHaveBeenCalledWith('deeply/nested/path', { recursive: true });
      expect(mockFs.writeFileSync).toHaveBeenCalledWith(filePath, fileContent, {
        encoding: 'utf8',
        mode: 0o644,
      });
    });
  });

  describe('generateLocalizationFile', () => {
    it('should generate complete localization file from multiple features', () => {
      const featurePaths = ['feature1/i18n', 'feature2/i18n', 'feature3/i18n'];

      jest.spyOn(generator, 'getFeaturePaths').mockReturnValue(featurePaths);

      const mockLocalizationData = {
        'feature1/i18n': {
          en: { translation: { hello: 'Hello', welcome: 'Welcome' } },
          de: { translation: { hello: 'Hallo' } },
        },
        'feature2/i18n': {
          en: { translation: { goodbye: 'Goodbye', thanks: 'Thanks' } },
          fr: { translation: { hello: 'Bonjour' } },
        },
        'feature3/i18n': {
          en: { translation: { error: 'Error' } },
          de: { translation: { goodbye: 'Auf Wiedersehen' } },
        },
      };

      jest.spyOn(generator, 'getLocalizationFromFolder').mockImplementation((folder) => {
        return mockLocalizationData[folder] || {};
      });

      const writeSpy = jest.spyOn(generator, 'writeLocalizationFile').mockImplementation(() => {});

      generator.generateLocalizationFile();

      expect(writeSpy).toHaveBeenCalledTimes(1);

      const expectedOutput = {
        en: {
          translation: {
            hello: 'Hello',
            welcome: 'Welcome',
            goodbye: 'Goodbye',
            thanks: 'Thanks',
            error: 'Error',
          },
        },
        de: {
          translation: {
            hello: 'Hallo',
            goodbye: 'Auf Wiedersehen',
          },
        },
        fr: {
          translation: {
            hello: 'Bonjour',
          },
        },
      };

      const actualContent = JSON.parse(writeSpy.mock.calls[0][0]);
      expect(actualContent).toEqual(expectedOutput);

      const actualPath = writeSpy.mock.calls[0][1];
      expect(actualPath).toContain(generator.pathToWriteLocalization);
      expect(actualPath).toContain(defaultConfig.localizationFile);
    });

    it('should do nothing when no feature paths are found', () => {
      jest.spyOn(generator, 'getFeaturePaths').mockReturnValue([]);
      const writeSpy = jest.spyOn(generator, 'writeLocalizationFile');

      generator.generateLocalizationFile();

      expect(writeSpy).not.toHaveBeenCalled();
    });

    it('should handle empty localization data', () => {
      const featurePaths = ['feature1/i18n'];

      jest.spyOn(generator, 'getFeaturePaths').mockReturnValue(featurePaths);
      jest.spyOn(generator, 'getLocalizationFromFolder').mockReturnValue({});
      const writeSpy = jest.spyOn(generator, 'writeLocalizationFile').mockImplementation(() => {});

      generator.generateLocalizationFile();

      expect(writeSpy).toHaveBeenCalledTimes(1);

      const actualContent = JSON.parse(writeSpy.mock.calls[0][0]);
      expect(actualContent).toEqual({});
    });

    it('should handle single language localization', () => {
      const featurePaths = ['feature1/i18n'];

      jest.spyOn(generator, 'getFeaturePaths').mockReturnValue(featurePaths);
      jest.spyOn(generator, 'getLocalizationFromFolder').mockReturnValue({
        en: { translation: { hello: 'Hello' } },
      });
      const writeSpy = jest.spyOn(generator, 'writeLocalizationFile').mockImplementation(() => {});

      generator.generateLocalizationFile();

      expect(writeSpy).toHaveBeenCalledTimes(1);

      const actualContent = JSON.parse(writeSpy.mock.calls[0][0]);
      expect(actualContent).toEqual({
        en: { translation: { hello: 'Hello' } },
      });
    });

    it('should generate proper output path', () => {
      const featurePaths = ['feature1/i18n'];

      jest.spyOn(generator, 'getFeaturePaths').mockReturnValue(featurePaths);
      jest.spyOn(generator, 'getLocalizationFromFolder').mockReturnValue({
        en: { translation: { test: 'value' } },
      });
      const writeSpy = jest.spyOn(generator, 'writeLocalizationFile').mockImplementation(() => {});

      generator.generateLocalizationFile();

      const actualPath = writeSpy.mock.calls[0][1];
      const expectedPath = path.join(
        process.cwd(), // Project root
        generator.pathToWriteLocalization,
        defaultConfig.localizationFile
      );

      expect(actualPath).toBe(expectedPath);
    });
  });
});
