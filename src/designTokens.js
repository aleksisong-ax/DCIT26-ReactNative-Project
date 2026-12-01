// Shared visual tokens for the existing StudyPrep look and feel.
export const palette = {
  brand: '#5921db',
  brandHeader: '#5935c7',
  brandHover: '#4d1dc2',
  brandSoft: '#f1eafb',
  text: '#291a40',
  textMuted: '#6d5f7b',
  textSoft: '#806da0',
  surface: '#ffffff',
  surfaceSubtle: '#faf9fc',
  border: '#e7dff1',
  borderStrong: '#d8cce7',
  focus: '#8b69d8',
  error: '#a32242',
  success: '#21734e',
  warning: '#6d4a12',
};

export const radii = {
  control: 12,
  card: 16,
  panel: 18,
  pill: 999,
};

export const controlSize = {
  minTap: 44,
  minButton: 48,
  minInput: 48,
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const interaction = {
  focus: {
    borderWidth: 1,
    borderColor: palette.focus,
    shadowColor: palette.focus,
    shadowOpacity: 0.18,
    shadowRadius: 4,
    elevation: 2,
  },
  disabled: { opacity: 0.5 },
  hovered: { opacity: 0.94 },
  pressed: { opacity: 0.78 },
};
