import type { TextStyle } from 'react-native';

export const font = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

// Static styles keep recycled rows free of extra components and subscriptions.
export const typography = {
  screenTitle: { fontFamily: font.semibold, fontSize: 33, lineHeight: 47, letterSpacing: -1.35 },
  navigationTitle: { fontFamily: font.semibold, fontSize: 17, letterSpacing: -0.4 },
  company: { fontFamily: font.medium, fontSize: 18, letterSpacing: -0.4 },
  displayPrice: { fontFamily: font.semibold, fontSize: 49, lineHeight: 61, letterSpacing: -2.1 },
  performance: { fontFamily: font.semibold, fontSize: 16, letterSpacing: -0.3 },
  rowValue: { fontFamily: font.semibold, fontSize: 17, lineHeight: 25, letterSpacing: -0.45 },
  rowChange: { fontFamily: font.medium, fontSize: 14, lineHeight: 22, letterSpacing: -0.2 },
  caption: { fontFamily: font.regular, fontSize: 13, lineHeight: 22 },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 23 },
  supporting: { fontFamily: font.regular, fontSize: 15 },
  action: { fontFamily: font.semibold, fontSize: 15 },
  tab: { fontFamily: font.medium, fontSize: 14 },
  input: { fontFamily: font.regular, fontSize: 16 },
  axis: { fontFamily: font.regular, fontSize: 12 },
  status: { fontFamily: font.medium, fontSize: 13, letterSpacing: -0.15 },
} as const satisfies Record<string, TextStyle>;
