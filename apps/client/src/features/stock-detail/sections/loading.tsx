import { View } from 'react-native';
import { useTheme } from '@/shared/ui';
import { Trace } from '@/shared/ui/Trace';

export function Placeholder({ width, height }: { width: number; height: number }) {
  const theme = useTheme();
  return (
    <View
      style={{
        width,
        height,
        borderRadius: height / 2,
        backgroundColor: theme.dark ? '#232B28' : '#EDF0EE',
      }}
    />
  );
}

export function QuoteLoading() {
  return (
    <View accessible accessibilityLabel="Loading stock details" accessibilityState={{ busy: true }}>
      <View style={{ height: 34, flexDirection: 'row', alignItems: 'center', gap: 11 }}>
        <Placeholder width={32} height={32} />
        <Placeholder width={92} height={14} />
      </View>
      <View style={{ height: 61, marginTop: 8, justifyContent: 'center' }}>
        <Placeholder width={177} height={38} />
      </View>
    </View>
  );
}

export function HistoryLoading() {
  return (
    <View style={{ height: 280, paddingTop: 4, justifyContent: 'center' }}>
      <Trace label="Loading price history" />
      <View
        style={{
          position: 'absolute',
          bottom: 6,
          left: 22,
          right: 22,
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
