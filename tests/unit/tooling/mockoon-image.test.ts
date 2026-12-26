import fs from 'node:fs';
import path from 'node:path';

const projectRoot = path.resolve(__dirname, '../../..');
const read = (file: string): string => fs.readFileSync(path.join(projectRoot, file), 'utf8');

const dockerfile = read('Mockoon.Dockerfile');
const entrypoint = read('scripts/docker/mockoon-entrypoint.sh');

const copies = [...dockerfile.matchAll(/^COPY (\S+) (\S+)$/gmu)].map(([, source, target]) => ({
  source: source ?? '',
  target: target ?? '',
}));

const commandLines = entrypoint
  .split('\n')
  .map((line) => line.trim())
  .filter((line) => line !== '' && !line.startsWith('#'));

describe('Mockoon image and entrypoint (specs/social-sign-in, S1.1)', () => {
  it('imports the checksum-verified spec at build time, in the same layer as the check', () => {
    expect(dockerfile).toContain(
      [
        'RUN echo "${OPENAPI_SPEC_SHA256}  /app/data.yaml" | sha256sum -c - \\',
        '    && mockoon-cli import --input /app/data.yaml --output /app/base.json',
      ].join('\n')
    );
  });

  it('repeats the download of the spec, which ADD cannot, and fails when every try failed', () => {
    const download = /^RUN url=(\S+); \\\n([\s\S]*?)\n {4}exit 1$/mu.exec(dockerfile);

    expect(dockerfile).not.toMatch(/^ADD /mu);
    expect(download?.[1]).toMatch(/^https:\/\/raw\.githubusercontent\.com\/VilnaCRM-Org\//u);
    expect(download?.[2]).toContain('for pause in 2 5 10 20 0; do');
    expect(download?.[2]).toContain('-O /app/data.yaml "$url" && exit 0;');
  });

  it('copies only the merge scripts, the mock photo and the entrypoint, all existing', () => {
    expect(copies).toEqual([
      { source: 'scripts/mockoon-social-oauth.js', target: '/app/mockoon-social-oauth.js' },
      { source: 'scripts/mockoon-avatar.js', target: '/app/mockoon-avatar.js' },
      { source: 'docker/mockoon/avatar.webp', target: '/app/mock-avatar.webp' },
      { source: 'scripts/docker/mockoon-entrypoint.sh', target: '/app/mockoon-entrypoint.sh' },
    ]);
    copies.forEach(({ source }) =>
      expect(fs.existsSync(path.join(projectRoot, source))).toBe(true)
    );
  });

  it('starts through the entrypoint and keeps the health probe on the imported API', () => {
    expect(dockerfile.trimEnd().split('\n').at(-1)).toBe(
      'CMD ["sh", "/app/mockoon-entrypoint.sh"]'
    );
    expect(dockerfile).toContain(
      [
        'HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=3',
        'CMD ["wget", "-q", "-O", "/dev/null", "http://localhost:8080/api/users"]',
      ].join(' ')
    );
  });

  it('fails closed and merges both overlays before Mockoon starts listening', () => {
    expect(entrypoint.startsWith('#!/usr/bin/env sh\n')).toBe(true);
    expect(commandLines).toEqual([
      'set -eu',
      'node /app/mockoon-social-oauth.js /app/base.json /tmp/mockoon-oauth.json',
      'node /app/mockoon-avatar.js /tmp/mockoon-oauth.json /tmp/mockoon-env.json',
      'exec mockoon-cli start --data /tmp/mockoon-env.json --port 8080',
    ]);
  });

  it('runs the merge on the paths the image provides', () => {
    const [, script, input, between] = commandLines[1]?.split(' ') ?? [];
    const [, avatarScript, avatarInput] = commandLines[2]?.split(' ') ?? [];

    expect(copies.map(({ target }) => target)).toContain(script);
    expect(copies.map(({ target }) => target)).toContain(avatarScript);
    expect(dockerfile).toContain(`--output ${input}`);
    expect(avatarInput).toBe(between);
  });

  it('ships the photo the avatar overlay serves, as a real WebP', () => {
    const { AVATAR_FILE } = jest.requireActual<{ AVATAR_FILE: string }>(
      '../../../scripts/mockoon-avatar'
    );
    const photo = fs.readFileSync(path.join(projectRoot, 'docker/mockoon/avatar.webp'));

    expect(copies.map(({ target }) => target)).toContain(AVATAR_FILE);
    expect(photo.subarray(0, 4).toString('latin1')).toBe('RIFF');
    expect(photo.subarray(8, 12).toString('latin1')).toBe('WEBP');
  });
});
