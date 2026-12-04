import { screen } from '@testing-library/react';

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const hiddenPhotoPattern = (src: string): RegExp =>
  new RegExp(`aria-hidden="true"><img [^>]*alt="" src="${escaped(src)}"`);

export const queryPhoto = (): HTMLElement | null =>
  screen.queryByRole('presentation', { hidden: true });

export const getPhoto = (): HTMLElement => screen.getByRole('presentation', { hidden: true });
