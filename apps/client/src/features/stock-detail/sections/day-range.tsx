import { Text, View } from 'react-native';
import type { Stock } from '@/shared/data/types';
import { money } from '@/shared/format/money';
import { useTheme } from '@/shared/ui';
import { position } from '../model/measurements';
import { bold, medium, regular, styles } from '../styles';
import { Placeholder } from './loading';

export function DayRange({ stock: s }: { stock?: Stock }) {
  const t = useTheme();
  const color =
    !s || s.priceMinor === s.previousCloseMinor
      ? t.muted
      : s.priceMinor > s.previousCloseMinor
        ? t.positive
        : t.negative;
  return (
    <View style={[styles.range, { borderColor: t.divider }]}>
      <Text
        style={{
          color: t.ink,
          fontFamily: bold,
          fontSize: 18,
          letterSpacing: -0.5,
          lineHeight: 32,
        }}
      >
        Day range
      </Text>
      <View style={[styles.row, { marginTop: 12 }]}>
        {[s?.lowMinor, s?.highMinor].map((v, i) =>
          v === undefined ? (
            <View key={i} style={{ height: 24, justifyContent: 'center' }}>
              <Placeholder width={59} height={13} />
            </View>
          ) : (
            <Text
              key={i}
              maxFontSizeMultiplier={1.3}
              style={{ color: t.ink, fontFamily: medium, fontSize: 15, lineHeight: 24 }}
            >
              {money(v)}
            </Text>
          ),
        )}
      </View>
      <View
        style={{
          marginTop: 12,
          height: 4,
          borderRadius: 2,
          backgroundColor: t.dark ? '#222B27' : '#F0F3F0',
        }}
      >
        {s && (
          <View
            style={{
              height: 4,
              width: `${position(s.priceMinor, s.lowMinor, s.highMinor) * 100}%`,
              borderRadius: 2,
              backgroundColor: color,
            }}
          >
            <View style={[styles.marker, { backgroundColor: color, borderColor: t.bg }]} />
          </View>
        )}
      </View>
      <View style={[styles.row, { marginTop: 27 }]}>
        {[s?.openMinor, s?.previousCloseMinor].map((v, i) => (
          <View key={i} style={{ alignItems: i ? 'flex-end' : 'flex-start' }}>
            <Text
              maxFontSizeMultiplier={1.3}
              style={{ color: t.muted, fontFamily: regular, fontSize: 13, lineHeight: 22 }}
            >
              {i ? 'Previous close' : 'Open'}
            </Text>
            {v === undefined ? (
              <View style={{ height: 26, justifyContent: 'center' }}>
                <Placeholder width={69} height={15} />
              </View>
            ) : (
              <Text
                maxFontSizeMultiplier={1.3}
                style={{ color: t.ink, fontFamily: medium, fontSize: 17, lineHeight: 26 }}
              >
                {money(v)}
              </Text>
            )}
          </View>
        ))}
      </View>
    </View>
  );
}
