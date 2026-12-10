import Box from '@mui/material/Box';
import type { Meta, StoryObj } from '@storybook/react-webpack5';
import { type JSX, useRef } from 'react';

import BellSlotFrame from '@/components/ui-app-header/bell-slot-frame';
import {
  READ_HISTORY,
  storyClock,
  withFreshNotificationRepository,
  withRaisedNotifications,
} from '@stories/notification-story-decorators';
import { withMemoryRouter } from '@stories/router-decorators';
import { noop } from '@stories/story-callbacks';
import waitForText from '@stories/wait-for-text';
import type { NotificationDraftSet } from '@vilnacrm/platform-module/notifications/types';
import UINotificationOutlet from '@vilnacrm/platform-module/ui/notification-outlet';
import type { ShellLayout } from '@vilnacrm/platform-module/ui/types';

import useNotificationRecorder from '../hooks/use-notification-recorder';

import BellNotifications from './bell-notifications';

const THREE: NotificationDraftSet = {
  items: [
    { kind: 'success', messageKey: 'notification_center.seed.saved' },
    { kind: 'success', messageKey: 'notification_center.seed.email_sent' },
    { kind: 'success', messageKey: 'notification_center.seed.password_changed' },
  ],
};

const HISTORY_ROW = 'Ми надіслали посилання для підтвердження на нову адресу';

const STAGE = {
  page: { minHeight: '24rem', backgroundColor: '#FBFBFB' },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    height: '64px',
    paddingRight: '3rem',
    backgroundColor: '#FFFFFF',
  },
  main: { padding: '1rem' },
  heading: { font: 'inherit' },
} as const;

interface BellStageArgs {
  readonly layout: ShellLayout;
}

function BellStage({ layout }: BellStageArgs): JSX.Element {
  const revision = useNotificationRecorder(noop);
  const save = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  return (
    <Box sx={STAGE.page}>
      <Box component="header" sx={STAGE.header}>
        <BellSlotFrame layout={layout}>
          <BellNotifications layout={layout} revision={revision} onChunkFailure={noop} />
        </BellSlotFrame>
      </Box>
      <Box component="main" sx={STAGE.main}>
        <Box component="h1" ref={heading} tabIndex={-1} sx={STAGE.heading}>
          Налаштування
        </Box>
        <Box component="button" type="button" ref={save}>
          Зберегти
        </Box>
        <UINotificationOutlet returnFocusRef={save} fallbackFocusRef={heading} />
      </Box>
    </Box>
  );
}

const openBell = ({ canvasElement }: { canvasElement: HTMLElement }): Promise<void> => {
  const bell = canvasElement.querySelector<HTMLButtonElement>('button[aria-expanded]');
  bell?.click();

  return waitForText(canvasElement, HISTORY_ROW);
};

const meta: Meta<typeof BellStage> = {
  title: 'Modules/Notifications/BellNotifications',
  component: BellStage,
  tags: ['autodocs'],
  args: { layout: 'desktop' },
  decorators: [withMemoryRouter()],
  globals: { viewport: { value: 'xl', isRotated: false } },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The bell connector: the enabled bell with its unread badge and its single count ' +
          'description, the history panel host it opens and the merged outcome card beside ' +
          'it. The panel content loads as its own chunk on the first open and the card as its ' +
          'own chunk with the page; neither one can suspend the bell or the badge. Each story ' +
          'gets a fresh in-memory history, so marking rows read in one story never reaches ' +
          'another.',
      },
      story: { inline: false },
    },
  },
};

export default meta;

type Story = StoryObj<typeof BellStage>;

export const Closed: Story = { decorators: [withFreshNotificationRepository()] };

export const WithNotice: Story = {
  decorators: [withRaisedNotifications(THREE, storyClock), withFreshNotificationRepository()],
};

export const HistoryOpen: Story = {
  decorators: [withFreshNotificationRepository()],
  play: openBell,
};

export const AfterMarkAllRead: Story = {
  decorators: [withFreshNotificationRepository(READ_HISTORY)],
  play: openBell,
};

export const MobileShell: Story = {
  decorators: [withFreshNotificationRepository()],
  args: { layout: 'mobile' },
  globals: { viewport: { value: 'xs', isRotated: false } },
};
