import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useTheme } from './theme';
import { OfflineIllustration } from './OfflineIllustration';

type Props = { retry: () => void } & (
  { chart: true; title: string } | { chart?: false; offline: boolean }
);

export function Unavailable(props: Props) {
  const t = useTheme();
  const { height } = useWindowDimensions();
  const chart = props.chart;
  const soft = t.dark ? '#192F28' : '#E5F3EA';
  const onAccent = t.dark ? '#09382C' : '#FFFFFF';
  return (
    <View
      style={[
        styles.container,
        chart ? styles.chart : { paddingTop: Math.min(83, Math.max(16, height - 650)) },
      ]}
    >
      <OfflineIllustration chart={!!chart} soft={soft} onAccent={onAccent} />
      <Text
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
        maxFontSizeMultiplier={1.3}
        style={[styles.title, chart && styles.chartTitle, { color: t.ink }]}
      >
        {props.chart ? props.title : 'Stocks unavailable'}
      </Text>
      {!props.chart && (
        <Text style={[styles.description, { color: t.dark ? '#AABBB3' : '#596861' }]}>
          {props.offline
            ? 'You’re offline. Prices will appear\nwhen you reconnect.'
            : 'We couldn’t load prices. Please try again.'}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        onPress={props.retry}
        style={({ pressed }) => [
          styles.retry,
          chart && styles.chartRetry,
          { backgroundColor: chart ? soft : t.accent, opacity: pressed ? 0.75 : 1 },
        ]}
      >
        <Text
          maxFontSizeMultiplier={1.3}
          style={{
            fontFamily: 'Inter_600SemiBold',
            fontSize: chart ? 14 : 15,
            color: chart ? t.accent : onAccent,
          }}
        >
          Try again
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', paddingHorizontal: 16 },
  chart: { height: 280, justifyContent: 'center' },
  title: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 23,
    lineHeight: 31,
    letterSpacing: -0.8,
    marginTop: 20,
    textAlign: 'center',
  },
  chartTitle: { fontSize: 18, lineHeight: 25, letterSpacing: -0.45, marginTop: 8 },
  description: {
    fontFamily: 'Inter_400Regular',
    fontSize: 16,
    lineHeight: 23,
    letterSpacing: -0.25,
    marginTop: 9,
    textAlign: 'center',
  },
  retry: {
    marginTop: 23,
    minWidth: 148,
    minHeight: 48,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chartRetry: { marginTop: 15, minWidth: 121, minHeight: 44 },
});
