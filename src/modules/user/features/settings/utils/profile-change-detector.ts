import type TwoFactorCodeNormalizer from '@/modules/user/lib/two-factor-code-normalizer';
import type { UserEntity } from '@/modules/user/types/user/user-entity';

import type { ProfileChange } from '../types/user-profile/profile-change';
import type { ProfileFormValues } from '../types/user-profile/profile-form-values';
import type { ProfileSection } from '../types/user-profile/profile-section';

export default class ProfileChangeDetector {
  constructor(private readonly codes: TwoFactorCodeNormalizer) {}

  public detect(
    section: ProfileSection,
    user: UserEntity,
    values: ProfileFormValues
  ): ProfileChange | null {
    return this.sectionChanged(section, user, values) ? this.build(section, user, values) : null;
  }

  public sectionChanged(
    section: ProfileSection,
    user: UserEntity,
    values: ProfileFormValues
  ): boolean {
    if (section === 'fullName') return this.nameChanged(user, values.fullName);
    if (section === 'email') return this.emailChanged(user, values.email);
    return this.passwordChanged(values.newPassword);
  }

  public nameChanged(user: UserEntity, fullName: string): boolean {
    return fullName.trim() !== user.fullName.trim();
  }

  public passwordChanged(newPassword: string): boolean {
    return newPassword.trim() !== '';
  }

  public emailChanged(user: UserEntity, email: string): boolean {
    return email.trim().toLowerCase() !== user.email.trim().toLowerCase();
  }

  public setsFirstPassword(user: UserEntity): boolean {
    return user.hasPassword === false;
  }

  public twoFactorCode(raw: string): string | undefined {
    return this.codes.normalize(raw, 'any') ?? undefined;
  }

  private build(
    section: ProfileSection,
    user: UserEntity,
    values: ProfileFormValues
  ): ProfileChange {
    const { id } = user;
    if (section === 'fullName') return { kind: 'update', id, fullName: values.fullName.trim() };
    if (section === 'email') {
      const twoFactorCode = this.twoFactorCode(values.emailTwoFactorCode);
      return { kind: 'update', id, email: values.email.trim(), twoFactorCode };
    }
    return this.passwordChange(user, values);
  }

  private passwordChange(user: UserEntity, values: ProfileFormValues): ProfileChange {
    const { id } = user;
    if (this.setsFirstPassword(user)) {
      const twoFactorCode = this.twoFactorCode(values.passwordTwoFactorCode);
      return { kind: 'set_password', id, newPassword: values.newPassword, twoFactorCode };
    }
    const { currentPassword, newPassword } = values;
    return { kind: 'update', id, currentPassword, newPassword };
  }
}
