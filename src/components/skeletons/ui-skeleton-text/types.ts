import type { SxProps, Theme } from '@mui/material/styles';

export type SkeletonTextSize = 's' | 'm' | 'l';

export interface UISkeletonTextProps {
  id?: string;
  size?: SkeletonTextSize;
  width?: string | number;
  sx?: SxProps<Theme>;
}
