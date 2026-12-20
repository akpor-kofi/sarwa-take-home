import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, TextInput } from 'react-native';
import Animated from 'react-native-reanimated';
import { X } from 'lucide-react-native';
import { typography } from './foundations';
import { useTheme } from './theme';

type Props = {
  ref?: ComponentProps<typeof TextInput>['ref'];
  active: boolean;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  fieldStyle?: ComponentProps<typeof Animated.View>['style'];
};

// Keep the field mounted so the opening press can focus it synchronously.
export function SearchInput({ ref, active, value, onChangeText, placeholder, fieldStyle }: Props) {
  const t = useTheme();
  return (
    <>
      <Animated.View
        pointerEvents={active ? 'auto' : 'none'}
        accessibilityElementsHidden={!active}
        importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
        style={[styles.field, fieldStyle]}
      >
        <TextInput
          ref={ref}
          tabIndex={active ? 0 : -1}
          aria-hidden={!active}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={t.muted}
          selectionColor={t.caret}
          cursorColor={t.caret}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          accessibilityLabel={placeholder}
          style={[styles.input, { color: t.ink }]}
        />
      </Animated.View>
      {active && value.length > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          hitSlop={13}
          onPress={() => onChangeText('')}
          style={[styles.clear, { backgroundColor: t.muted }]}
        >
          <X size={12} strokeWidth={2.6} color={t.track} />
        </Pressable>
      )}
    </>
  );
}
const styles = StyleSheet.create({
  field: { position: 'absolute', left: 46, right: 44, top: 0, bottom: 0, justifyContent: 'center' },
  input: {
    outlineWidth: 0,
    ...typography.input,
    padding: 0,
    height: '100%',
  },
  clear: {
    position: 'absolute',
    right: 18,
    top: '50%',
    marginTop: -9,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
