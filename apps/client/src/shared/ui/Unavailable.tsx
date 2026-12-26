import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { ActionButton } from './ActionButton';
import { useTheme } from './theme';
import { OfflineIllustration } from './OfflineIllustration';
import { font, layout, space, typography } from './foundations';

type Props = { retry: () => void } & (
  { chart: true; title: string } | { chart?: false; offline: boolean }
);

export function Unavailable(props: Props) {
  const t = useTheme();
  const { height } = useWindowDimensions();
  const chart = props.chart;
  return (
    <View
      style={[
        styles.container,
        chart ? styles.chart : { paddingTop: Math.min(83, Math.max(16, height - 650)) },
      ]}
    >
      <OfflineIllustration chart={!!chart} soft={t.retrySurface} onAccent={t.onAccent} />
      <Text
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
        maxFontSizeMultiplier={1.3}
        style={[styles.title, chart && styles.chartTitle, { color: t.ink }]}
      >
        {props.chart ? props.title : 'Stocks unavailable'}
      </Text>
      {!props.chart && (
        <Text style={[styles.description, { color: t.errorDescription }]}>
          {props.offline
            ? 'You’re offline. Prices will appear\nwhen you reconnect.'
            : 'We couldn’t load prices. Please try again.'}
        </Text>
      )}
      <ActionButton
        label="Try again"
        onPress={props.retry}
        variant={chart ? 'soft' : 'primary'}
        style={chart ? styles.chartRetry : styles.retry}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', paddingHorizontal: space.lg },
  chart: { height: layout.chartHeight, justifyContent: 'center' },
  title: {
    fontFamily: font.semibold,
    fontSize: 23,
    lineHeight: 31,
    letterSpacing: -0.8,
    marginTop: 20,
    textAlign: 'center',
  },
  chartTitle: { fontSize: 18, lineHeight: 25, letterSpacing: -0.45, marginTop: space.sm },
  description: {
    ...typography.body,
    letterSpacing: -0.25,
    marginTop: 9,
    textAlign: 'center',
  },
  retry: { marginTop: 23, minWidth: 148 },
  chartRetry: { marginTop: 15, minWidth: 121 },
});
