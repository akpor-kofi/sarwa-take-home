import { memo, useLayoutEffect, useRef } from 'react';
import { Platform, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import Animated, { FadeInDown, FadeInUp, useReducedMotion } from 'react-native-reanimated';
import { duration } from './foundations';

// React Native Web compiles these keyframes to CSS. Keep the incoming digit
// inside its line box throughout the transition, including on rapid updates.
function webMotion(offset: string) {
  return {
    animationDuration: `${duration.webPrice}ms`,
    animationTimingFunction: 'ease-out',
    animationKeyframes: {
      from: { transform: `translateY(${offset})`, opacity: 0.75 },
      to: { transform: 'translateY(0)', opacity: 1 },
    },
  };
}

const web =
  Platform.OS === 'web'
    ? StyleSheet.create({
        up: { ...webMotion('8%'), textAlign: 'center' },
        down: { ...webMotion('-8%'), textAlign: 'center' },
      })
    : null;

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
  const digitWidth = (font.fontSize ?? 16) * 0.64;
  const enter = web
    ? undefined
    : dy > 0
      ? FadeInDown.duration(duration.price).withInitialValues({ transform: [{ translateY: dy }] })
      : FadeInUp.duration(duration.price).withInitialValues({ transform: [{ translateY: dy }] });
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
        const digit = /\d/.test(char);
        const changed = animate && !reduced && digit && char !== old.at(-place);
        const key = place + char;
        if (web && digit) {
          return (
            <Text
              key={key}
              style={[
                font,
                { width: digitWidth, textAlign: 'center' },
                changed && (dy > 0 ? web.up : web.down),
              ]}
            >
              {char}
            </Text>
          );
        }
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
