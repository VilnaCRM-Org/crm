import TextField from '@mui/material/TextField';
import type { TextFieldProps } from '@mui/material/TextField';
import type { JSX } from 'react';

import renderWithTheme from '@/components/render-with-theme';
import Theme from '@/components/ui-text-field/theme';

export default function UITextField(props: TextFieldProps): JSX.Element {
  return renderWithTheme(Theme, TextField, props);
}
