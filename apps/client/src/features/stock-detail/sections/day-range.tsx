import { Text, View } from 'react-native';
import type { Stock } from '@/shared/data/types';
import { money } from '@/shared/format/money';
import { useTheme } from '@/shared/ui';
import { position } from '../model/measurements';
import { styles } from '../styles';
import { Placeholder } from './loading';
import { font, space, typography } from '@/shared/ui/foundations';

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
          fontFamily: font.semibold,
          fontSize: 18,
          letterSpacing: -0.5,
          lineHeight: 32,
        }}
      >
        Day range
      </Text>
      <View style={[styles.row, { marginTop: space.md }]}>
        {[s?.lowMinor, s?.highMinor].map((v, i) =>
          v === undefined ? (
            <View key={i} style={{ height: 24, justifyContent: 'center' }}>
              <Placeholder width={59} height={13} />
            </View>
          ) : (
            <Text
              key={i}
              maxFontSizeMultiplier={1.3}
              style={{ color: t.ink, fontFamily: font.medium, fontSize: 15, lineHeight: 24 }}
            >
              {money(v)}
            </Text>
          ),
        )}
      </View>
      <View
        style={{
          marginTop: space.md,
          height: 4,
          borderRadius: 2,
          backgroundColor: t.subtleSurface,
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
            <Text maxFontSizeMultiplier={1.3} style={{ color: t.muted, ...typography.caption }}>
              {i ? 'Previous close' : 'Open'}
            </Text>
            {v === undefined ? (
              <View style={{ height: 26, justifyContent: 'center' }}>
                <Placeholder width={69} height={15} />
              </View>
            ) : (
              <Text
                maxFontSizeMultiplier={1.3}
                style={{ color: t.ink, fontFamily: font.medium, fontSize: 17, lineHeight: 26 }}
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
