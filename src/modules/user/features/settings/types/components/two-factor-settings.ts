import type { SxProps, Theme } from '@mui/material/styles';
import type { ChangeEvent, ReactNode, Ref, RefObject } from 'react';
import type { FieldValues } from 'react-hook-form';

import type { UIFormProps } from '@/modules/user/components/types/ui-form';
import type { TwoFactorDto } from '@/modules/user/types/user/two-factor-dto';
import type { RecoveryCodeSet } from '@/modules/user/types/user/two-factor-settings-entity';

import type {
  TwoFactorSettingsView,
  TwoFactorSettingsViewState,
} from '../two-factor/settings-view';

export interface TwoFactorSettingsSectionProps {
  readonly twoFactorEnabled: boolean | null;
}

export interface StepItemProps {
  readonly position: number;
  readonly text: string;
  readonly textSx?: SxProps<Theme>;
  readonly rowSx?: SxProps<Theme>;
  readonly action?: ReactNode;
  readonly children?: ReactNode;
}

export interface CardHeaderProps {
  readonly title: string;
  readonly focus: boolean;
  readonly divided: boolean;
}

export interface KeyChipProps {
  readonly secret: string;
  readonly chipRef: RefObject<HTMLElement | null>;
}

export interface CopyButtonProps {
  readonly text: string;
  readonly targetRef: RefObject<HTMLElement | null>;
  readonly label: string;
  readonly copiedText: string;
  readonly failedText: string;
}

export interface ConfirmCodeFieldProps {
  readonly view: TwoFactorSettingsViewState;
  readonly disabled: boolean;
}

export type SetupFormProps = ConfirmationFormProps<TwoFactorDto>;

export interface SetupGuideProps {
  readonly otpauthUri: string | null;
  readonly secret: string | null;
}

export interface KeyBlockProps {
  readonly secret: string;
  readonly copyLabel: string;
}

export interface CopyLabelProps {
  readonly label: string;
  readonly copiedText: string;
  readonly copied: boolean;
}

export interface KeyCopyButtonProps {
  readonly label: string;
  readonly copied: boolean;
  readonly onCopy: () => void;
}

export interface KeyInfoBubbleProps {
  readonly id: string;
  readonly open: boolean;
  readonly text: string;
}

export interface ScanStepBodyProps {
  readonly otpauthUri: string | null;
  readonly secret: string | null;
}

export type CodesFormProps = ConfirmationFormProps<FieldValues>;

export interface CodesBlockProps {
  readonly codes: RecoveryCodeSet;
}

export interface StatusHeadingProps {
  readonly text: string | null;
  readonly focus: boolean;
}

export interface SavedCheckboxProps {
  readonly checked: boolean;
  readonly onChange: (event: ChangeEvent<HTMLInputElement>) => void;
}

export type ConfirmationFormProps<T extends FieldValues> = Pick<
  UIFormProps<T>,
  | 'onSubmit'
  | 'defaultValues'
  | 'error'
  | 'errorAction'
  | 'errorOccurrence'
  | 'submitRef'
  | 'title'
  | 'titleRef'
  | 'subtitle'
  | 'showTitle'
  | 'showSubtitle'
  | 'submitLabel'
  | 'submittingLabel'
  | 'submitBlockedReason'
>;

export type DisableFormProps = ConfirmationFormProps<TwoFactorDto>;

export type RegenerateFormProps = ConfirmationFormProps<FieldValues>;

export interface ConfirmationFormViewProps<T extends FieldValues> {
  readonly form: ConfirmationFormProps<T>;
  readonly isSubmitting: boolean;
  readonly footer?: ReactNode;
  readonly children: ReactNode;
}

export interface OnActionsProps {
  readonly onDisable: () => void;
  readonly onRegenerate: () => void;
  readonly returnTo: TwoFactorSettingsView | null;
}

export interface CancelButtonProps {
  readonly onCancel: () => void;
  readonly disabled: boolean;
  readonly buttonRef: Ref<HTMLButtonElement>;
}

export interface DisableCodeFieldProps {
  readonly view: TwoFactorSettingsViewState;
  readonly busy: boolean;
}
