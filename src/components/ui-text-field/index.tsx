import TextField from '@mui/material/TextField';
import type { TextFieldProps } from '@mui/material/TextField';
import type { JSX } from 'react';

import Theme from '@/components/ui-text-field/theme';
import renderWithTheme from '@vilnacrm/platform-module/ui/render-with-theme';

export default function UITextField(props: TextFieldProps): JSX.Element {
  return renderWithTheme(Theme, TextField, props);
}
