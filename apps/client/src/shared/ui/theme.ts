import { useColorScheme } from 'react-native';

const light = {
  dark: false,
  bg: '#FDFDFC',
  ink: '#131A17',
  muted: '#66716C',
  track: '#EEF1EE',
  divider: '#E9ECE9',
  positive: '#007954',
  negative: '#C34341',
  accent: '#073E32',
  selected: '#FFFFFF',
  disc: '#F3F5F4',
};
const dark = {
  dark: true,
  bg: '#111614',
  ink: '#F5F8F6',
  muted: '#A3AEA9',
  track: '#222826',
  divider: '#28302D',
  positive: '#5AD8AA',
  negative: '#FF9089',
  accent: '#A3E7CD',
  selected: '#414946',
  disc: '#F3F5F4',
};

export function useTheme() {
  const system = useColorScheme();
  const override = process.env.EXPO_PUBLIC_THEME;
  return (override === 'dark' || override === 'light' ? override : system) === 'dark'
    ? dark
    : light;
}
