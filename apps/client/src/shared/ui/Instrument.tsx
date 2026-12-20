import { memo } from 'react';
import { Image, Text, View } from 'react-native';
import Svg, { Path, Line } from 'react-native-svg';
import marks from './marks.json';
import { logoSource } from './logos';
import { trendColor, useTheme } from './theme';
import { linePath } from './line';
import { fixed, font, layout } from './foundations';

function LogoArtwork({ symbol, size }: { symbol: string; size: number }) {
  if (Object.hasOwn(marks, symbol)) {
    return (
      <Svg width={size * 0.54} height={size * 0.54} viewBox="0 0 24 24">
        <Path {...marks[symbol as keyof typeof marks]} />
      </Svg>
    );
  }

  const asset = logoSource(symbol);
  if (asset) {
    return (
      <Image
        key={symbol}
        source={asset()}
        accessible={false}
        resizeMode="contain"
        fadeDuration={0}
        style={{ width: size * 0.7, height: size * 0.54 }}
      />
    );
  }

  return (
    <Text
      allowFontScaling={false}
      style={{ color: fixed.initials, fontFamily: font.bold, fontSize: size * 0.32 }}
    >
      {symbol.slice(0, 2)}
    </Text>
  );
}

export const Logo = memo(function Logo({
  symbol,
  size = layout.logoSize,
}: {
  symbol: string;
  size?: number;
}) {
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
      <LogoArtwork symbol={symbol} size={size} />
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
  const color = trendColor(theme, last, baseline);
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
