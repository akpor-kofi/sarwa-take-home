import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { layout, radius, typography } from './foundations';
import { useTheme } from './theme';

type Props = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'browse' | 'soft' | 'secondary' | 'destructive';
  style?: StyleProp<ViewStyle>;
};

export function ActionButton({ label, onPress, variant = 'primary', style }: Props) {
  const t = useTheme();
  const { backgroundColor, color, pressedOpacity } = {
    primary: { backgroundColor: t.accent, color: t.onAccent, pressedOpacity: 0.75 },
    browse: { backgroundColor: t.emptyAction, color: t.onAccent, pressedOpacity: 0.85 },
    soft: { backgroundColor: t.retrySurface, color: t.accent, pressedOpacity: 0.75 },
    secondary: { backgroundColor: t.track, color: t.accent, pressedOpacity: 1 },
    destructive: { backgroundColor: 'transparent', color: t.destructive, pressedOpacity: 1 },
  }[variant];
  const compact = variant === 'soft';
  const sheet = variant === 'secondary' || variant === 'destructive';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        compact && styles.compact,
        sheet && styles.sheet,
        { backgroundColor, opacity: pressed ? pressedOpacity : 1 },
        style,
      ]}
    >
      <Text
        maxFontSizeMultiplier={variant === 'primary' || compact ? 1.3 : undefined}
        style={[styles.label, compact && styles.small, { color }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}
const styles = StyleSheet.create({
  button: {
    minHeight: layout.actionHeight,
    borderRadius: radius.action,
    justifyContent: 'center',
    alignItems: 'center',
  },
  compact: { minHeight: layout.controlHeight, borderRadius: radius.control },
  sheet: { minHeight: 50, borderRadius: 25, padding: 10 },
  label: { ...typography.action, textAlign: 'center' },
  small: { fontSize: 14 },
});
