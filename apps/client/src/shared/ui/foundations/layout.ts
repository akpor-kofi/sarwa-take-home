// Shared measurements in React Native layout units. Keep illustration geometry local.
export const layout = {
  maxWidth: 520,
  gutter: 22,
  controlHeight: 44,
  actionHeight: 48,
  stockRowHeight: 75,
  logoSize: 40,
  detailLogoSize: 32,
  chartHeight: 280,
  sparkWidth: 73,
  sparkHeight: 36,
} as const;

export const radius = {
  control: layout.controlHeight / 2,
  action: layout.actionHeight / 2,
  sheet: 30,
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
