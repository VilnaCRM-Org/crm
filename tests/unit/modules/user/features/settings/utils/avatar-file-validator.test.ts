import AvatarFileValidator from '@/modules/user/features/settings/utils/avatar-file-validator';
import { AVATAR_MAX_BYTES, buildAvatarFile } from '@tests/builders';

const validator = new AvatarFileValidator();

describe('AvatarFileValidator', () => {
  it('accepts exactly JPEG, PNG and WebP in the file picker', () => {
    expect(new AvatarFileValidator().accept).toBe('image/jpeg,image/png,image/webp');
  });

  it.each(['image/jpeg', 'image/png', 'image/webp'])('lets a small %s through', (type) => {
    expect(validator.problemOf(buildAvatarFile({ type }))).toBeNull();
  });

  it('lets a file of exactly 2 MiB through', () => {
    expect(validator.problemOf(buildAvatarFile({ size: AVATAR_MAX_BYTES }))).toBeNull();
  });

  it('rejects a file one byte over 2 MiB as too large', () => {
    expect(validator.problemOf(buildAvatarFile({ size: AVATAR_MAX_BYTES + 1 }))).toBe('too_large');
  });

  it.each(['image/gif', 'image/svg+xml', 'application/pdf', ''])(
    'rejects the type "%s" before the size',
    (type) => {
      const file = buildAvatarFile({ type, size: AVATAR_MAX_BYTES + 1 });

      expect(validator.problemOf(file)).toBe('wrong_type');
    }
  );
});
