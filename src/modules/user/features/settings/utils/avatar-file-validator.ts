import type { AvatarFileProblem } from '../types/avatar';

const ACCEPTED_TYPES: ReadonlySet<string> = new Set(['image/jpeg', 'image/png', 'image/webp']);

const MAX_BYTES = 2 * 1024 * 1024;

export default class AvatarFileValidator {
  public readonly accept = [...ACCEPTED_TYPES].join(',');

  public problemOf(file: File): AvatarFileProblem | null {
    if (!ACCEPTED_TYPES.has(file.type)) return 'wrong_type';
    return file.size > MAX_BYTES ? 'too_large' : null;
  }
}
