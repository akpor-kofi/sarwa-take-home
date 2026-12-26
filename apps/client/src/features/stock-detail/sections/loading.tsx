import { View } from 'react-native';
import { useTheme } from '@/shared/ui';
import { Trace } from '@/shared/ui/Trace';
import { layout, space, typography } from '@/shared/ui/foundations';

export function Placeholder({ width, height }: { width: number; height: number }) {
  const theme = useTheme();
  return (
    <View
      style={{
        width,
        height,
        borderRadius: height / 2,
        backgroundColor: theme.skeleton,
      }}
    />
  );
}

export function QuoteLoading() {
  return (
    <View accessible accessibilityLabel="Loading stock details" accessibilityState={{ busy: true }}>
      <View style={{ height: 34, flexDirection: 'row', alignItems: 'center', gap: 11 }}>
        <Placeholder width={layout.detailLogoSize} height={layout.detailLogoSize} />
        <Placeholder width={92} height={14} />
      </View>
      <View
        style={{
          height: typography.displayPrice.lineHeight,
          marginTop: space.sm,
          justifyContent: 'center',
        }}
      >
        <Placeholder width={177} height={38} />
      </View>
    </View>
  );
}

export function HistoryLoading() {
  return (
    <View style={{ height: layout.chartHeight, paddingTop: 4, justifyContent: 'center' }}>
      <Trace label="Loading price history" />
      <View
        style={{
          position: 'absolute',
          bottom: 6,
          left: layout.gutter,
          right: layout.gutter,
          flexDirection: 'row',
          justifyContent: 'space-between',
        }}
      >
        {[0, 1, 2, 3, 4].map((i) => (
          <Placeholder key={i} width={38} height={10} />
        ))}
      </View>
    </View>
  );
}
