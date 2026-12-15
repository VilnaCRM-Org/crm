import styled from '@emotion/styled';
import ButtonBase from '@mui/material/ButtonBase';
import CircularProgress from '@mui/material/CircularProgress';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import SvgIcon from '@mui/material/SvgIcon';
import { type ChangeEvent, type JSX, type MouseEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import UILiveStatus from '@vilnacrm/platform-module/ui/ui-live-status';

import { ReactComponent as EditIcon } from '../../assets/edit-02.svg';
import type {
  AvatarBusyStatusProps,
  AvatarControlProps,
  AvatarFileInputProps,
  AvatarMenuButtonProps,
  AvatarMenuProps,
} from '../../types/components/profile-header';

import styles from './styles';

const BUTTON_ID = 'settings-avatar-button';

const MENU_ID = 'settings-avatar-menu';

const HiddenFileInput = styled('input')(styles.fileInput);

export function AvatarBusyStatus({ busy }: AvatarBusyStatusProps): JSX.Element {
  const { t } = useTranslation();
  const removing = busy === 'remove' ? t('settings.avatar.busy.remove') : '';

  return <UILiveStatus message={busy === 'upload' ? t('settings.avatar.busy.upload') : removing} />;
}

export function AvatarFileInput({ inputRef, accept, onUpload }: AvatarFileInputProps): JSX.Element {
  const { t } = useTranslation();
  const pick = (event: ChangeEvent<HTMLInputElement>): void => {
    const input = event.currentTarget;
    const [file] = Array.from(input.files ?? []);
    input.value = '';
    if (file !== undefined) onUpload(file);
  };

  return (
    <HiddenFileInput
      ref={inputRef}
      type="file"
      tabIndex={-1}
      accept={accept}
      aria-label={t('settings.avatar.file_label')}
      onChange={pick}
    />
  );
}

export function AvatarMenu(props: AvatarMenuProps): JSX.Element {
  const { t } = useTranslation();
  const choose = (action: () => void) => (): void => {
    props.onClose();
    action();
  };

  return (
    <Menu
      anchorEl={props.anchor}
      open={props.anchor !== null}
      onClose={props.onClose}
      slotProps={{ list: { id: MENU_ID, 'aria-labelledby': BUTTON_ID } }}
    >
      <MenuItem onClick={choose(props.onPickFile)}>{t('settings.avatar.upload')}</MenuItem>
      {props.hasAvatar && (
        <MenuItem onClick={choose(props.onRemove)}>{t('settings.avatar.remove')}</MenuItem>
      )}
    </Menu>
  );
}

export function AvatarMenuButton(props: AvatarMenuButtonProps): JSX.Element {
  const { t } = useTranslation();

  return (
    <ButtonBase
      ref={props.buttonRef}
      id={BUTTON_ID}
      aria-label={t('settings.avatar.change')}
      aria-haspopup="menu"
      aria-expanded={props.expanded}
      aria-controls={props.expanded ? MENU_ID : undefined}
      aria-disabled={props.busy !== null}
      onClick={props.onOpen}
      sx={styles.badge}
    >
      {props.busy === null ? (
        <SvgIcon component={EditIcon} inheritViewBox sx={styles.badgeIcon} />
      ) : (
        <CircularProgress aria-hidden="true" size={14} thickness={5} sx={styles.badgeSpinner} />
      )}
    </ButtonBase>
  );
}

export default function AvatarControl(props: AvatarControlProps): JSX.Element {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const open = (event: MouseEvent<HTMLButtonElement>): void => {
    if (props.busy === null) setAnchor(event.currentTarget);
  };

  return (
    <>
      <AvatarMenuButton
        buttonRef={props.buttonRef}
        busy={props.busy}
        expanded={anchor !== null}
        onOpen={open}
      />
      <AvatarMenu
        anchor={anchor}
        hasAvatar={props.hasAvatar}
        onClose={(): void => setAnchor(null)}
        onPickFile={(): void => inputRef.current?.click()}
        onRemove={props.onRemove}
      />
      <AvatarFileInput inputRef={inputRef} accept={props.accept} onUpload={props.onUpload} />
      <AvatarBusyStatus busy={props.busy} />
    </>
  );
}
