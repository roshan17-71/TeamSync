export const colors = {
  primary: '#6039CC',
  primaryPressed: '#4E2CAD',
  primarySoft: '#F0EDFB',
  navy: '#131354',
  textMuted: '#66668A',
  background: '#F9F8FD',
  surface: '#FFFFFF',
  border: '#E6E3F4',
  blueSoft: '#DBEBFC',
  blue: '#1E5BB8',
  greenSoft: '#E6F6EF',
  green: '#14875A',
  orangeSoft: '#FCECD7',
  orange: '#A85B00',
  redSoft: '#FDE8EB',
  red: '#C62F45',
  white: '#FFFFFF',
  overlay: 'rgba(19, 19, 84, 0.45)',
} as const;

export const fonts = {
  heading: 'Poppins_600SemiBold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
} as const;

export const typography = {
  screenTitle: {
    fontFamily: fonts.heading,
    fontSize: 24,
    lineHeight: 32,
  },
  sectionTitle: {
    fontFamily: fonts.heading,
    fontSize: 18,
    lineHeight: 26,
  },
  cardTitle: {
    fontFamily: fonts.heading,
    fontSize: 16,
    lineHeight: 24,
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
  },
  bodyMedium: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    lineHeight: 20,
  },
  caption: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 16,
  },
  captionMedium: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    lineHeight: 16,
  },
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  control: 12,
  card: 16,
  pill: 999,
} as const;

export const sizes = {
  buttonHeight: 48,
  minTapTarget: 44,
  iconSm: 16,
  iconMd: 20,
  iconLg: 24,
} as const;

export type ThemeColors = typeof colors;
export type TypographyVariant = keyof typeof typography;

