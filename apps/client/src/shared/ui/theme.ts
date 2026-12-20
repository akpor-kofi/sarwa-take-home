import { useColorScheme } from 'react-native';
import { themes } from './foundations/colors';

export function useTheme() {
  const system = useColorScheme();
  const override = process.env.EXPO_PUBLIC_THEME;
  return (override === 'dark' || override === 'light' ? override : system) === 'dark'
    ? themes.dark
    : themes.light;
}

export function trendColor(theme: ReturnType<typeof useTheme>, value: number, baseline: number) {
  if (value === baseline) return theme.muted;
  return value > baseline ? theme.positive : theme.negative;
}
