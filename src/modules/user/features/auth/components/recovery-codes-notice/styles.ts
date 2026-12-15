import { customColors, paletteColors } from '@vilnacrm/platform-module/ui/theme/colors';
import { focusVisibleRing } from '@vilnacrm/platform-module/ui/theme/focus-ring';

export default {
  notice: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.75rem 1.5rem',
    marginTop: '1rem',
    padding: '0.75rem 1rem',
    backgroundColor: paletteColors.background.default,
    border: `1px solid ${paletteColors.background.subtle}`,
    borderRadius: '0.75rem',
    fontFamily: 'Golos',
  },
  message: {
    flex: '1 1 16rem',
    margin: 0,
    fontWeight: 500,
    fontSize: '1rem',
    lineHeight: '1.5rem',
    color: customColors.text.dark,
  },
  actions: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem 1rem' },
  link: {
    fontWeight: 600,
    fontSize: '1rem',
    lineHeight: '1.5rem',
    color: paletteColors.primary.linkText,
    textDecoration: 'underline',
    textDecorationColor: 'currentColor',
    ...focusVisibleRing,
  },
} as const;
