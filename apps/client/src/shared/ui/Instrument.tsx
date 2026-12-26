import { memo } from 'react';
import { Image, Text, View } from 'react-native';
import Svg, { Path, Line } from 'react-native-svg';
import marks from './marks.json';
import { logoSource } from './logos';
import { useTheme } from './theme';
import { linePath } from './line';
import { fixed, font, layout } from './foundations';

export const Logo = memo(function Logo({
  symbol,
  size = layout.logoSize,
}: {
  symbol: string;
  size?: number;
}) {
  const mark = Object.hasOwn(marks, symbol) ? marks[symbol as keyof typeof marks] : undefined;
  const asset = logoSource(symbol);
  return (
    <View
      accessible={false}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: fixed.disc,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {mark ? (
        <Svg width={size * 0.54} height={size * 0.54} viewBox="0 0 24 24">
          <Path {...mark} />
        </Svg>
      ) : asset ? (
        <Image
          key={symbol}
          source={asset()}
          accessible={false}
          resizeMode="contain"
          fadeDuration={0}
          style={{ width: size * 0.7, height: size * 0.54 }}
        />
      ) : (
        <Text
          allowFontScaling={false}
          style={{ color: fixed.initials, fontFamily: font.bold, fontSize: size * 0.32 }}
        >
          {symbol.slice(0, 2)}
        </Text>
      )}
    </View>
  );
});

export const Sparkline = memo(function Sparkline({
  values,
  baseline,
  width = layout.sparkWidth,
  height = layout.sparkHeight,
}: {
  values: readonly number[];
  baseline: number;
  width?: number;
  height?: number;
}) {
  const theme = useTheme();
  const min = Math.min(...values),
    max = Math.max(...values);
  const reference =
    max === min
      ? height / 2
      : 1 + Math.max(0, Math.min(1, (max - baseline) / (max - min))) * (height - 2);
  const last = values[values.length - 1];
  const color = last === baseline ? theme.muted : last > baseline ? theme.positive : theme.negative;
  return (
    <Svg width={width} height={height}>
      <Line x1={0} x2={width} y1={reference} y2={reference} stroke={theme.divider} />
      <Path
        d={linePath(values, width, height)}
        stroke={color}
        fill="none"
        strokeWidth={1.55}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </Svg>
  );
});
