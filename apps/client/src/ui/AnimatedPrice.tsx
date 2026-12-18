import { memo, useLayoutEffect, useRef } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import Animated, { FadeInDown, FadeInUp, useReducedMotion } from 'react-native-reanimated';

type Props = {
  text: string;
  style?: StyleProp<TextStyle>;
  animate?: boolean;
  maxFontSizeMultiplier?: number;
};
const amount = (s: string) => Number(s.replace('−', '-').replace(/[^0-9.-]/g, ''));
export const AnimatedPrice = memo(function AnimatedPrice({
  text,
  style,
  animate = true,
  maxFontSizeMultiplier = 1.4,
}: Props) {
  const previous = useRef(text);
  const reduced = useReducedMotion();
  const old = previous.current;
  useLayoutEffect(() => {
    previous.current = text;
  }, [text]);
  const { textAlign, width, height, ...font } = StyleSheet.flatten(style) ?? {};
  const dy = (font.lineHeight ?? font.fontSize ?? 16) * (amount(text) >= amount(old) ? 1 : -1);
  const enter =
    dy > 0
      ? FadeInDown.duration(220).withInitialValues({ transform: [{ translateY: dy }] })
      : FadeInUp.duration(220).withInitialValues({ transform: [{ translateY: dy }] });
  return (
    <View
      accessible
      accessibilityLabel={text}
      style={{
        width,
        height,
        flexDirection: 'row',
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent:
          textAlign === 'right' ? 'flex-end' : textAlign === 'center' ? 'center' : 'flex-start',
      }}
    >
      {Array.from(text, (char, i) => {
        const place = text.length - i;
        const changed = animate && !reduced && char !== old.at(-place) && /\d/.test(char);
        const key = place + char;
        return changed ? (
          <Animated.Text
            key={key}
            entering={enter}
            maxFontSizeMultiplier={maxFontSizeMultiplier}
            style={font}
          >
            {char}
          </Animated.Text>
        ) : (
          <Text key={key} maxFontSizeMultiplier={maxFontSizeMultiplier} style={font}>
            {char}
          </Text>
        );
      })}
    </View>
  );
});
