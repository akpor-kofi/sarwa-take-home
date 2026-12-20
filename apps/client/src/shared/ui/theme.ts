import { useColorScheme } from 'react-native';
import { themes } from './foundations/colors';

export function useTheme() {
  const system = useColorScheme();
  const override = process.env.EXPO_PUBLIC_THEME;
  return (override === 'dark' || override === 'light' ? override : system) === 'dark'
    ? themes.dark
    : themes.light;
}
