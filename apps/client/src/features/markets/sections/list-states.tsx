import { Pressable, Text, View } from 'react-native';
import type { Market } from '@/shared/data/types';
import { useTheme } from '@/shared/ui';
import { space } from '@/shared/ui/foundations';
import { Trace } from '@/shared/ui/Trace';
import { styles } from '../styles';

export function Notice({ message, retry }: { message: string; retry?: () => void }) {
  const t = useTheme();
  return (
    <View style={styles.notice}>
      <Text style={[styles.noticeText, { color: t.muted }]}>{message}</Text>
      {retry && (
        <Pressable accessibilityRole="button" onPress={retry} hitSlop={12}>
          <Text style={[styles.retry, { color: t.emphasis }]}>Try again</Text>
        </Pressable>
      )}
    </View>
  );
}

export function NoMatches({ term }: { term: string }) {
  return <Notice message={`No stocks match “${term}”`} />;
}

// Omit the footer entirely when idle so Legend List has nothing extra to measure.
export function catalogFooter(market: Market, width: number) {
  if (market.loadingMore) return <Trace />;
  if (!market.symbols.length) return;
  if (market.savedResults) return <RetryFooter width={width} saved retry={market.refresh} />;
  if (market.error && market.hasMore) return <RetryFooter width={width} retry={market.loadMore} />;
}

function RetryFooter({
  width,
  saved,
  retry,
}: {
  width: number;
  saved?: boolean;
  retry: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={retry}
      style={{ width, alignItems: 'center', padding: 18, gap: space.xs }}
    >
      {saved && <Text style={[styles.noticeText, { color: t.muted }]}>Showing saved matches</Text>}
      <Text style={[styles.retry, { color: t.emphasis }]}>
        {saved ? 'Try again' : 'Retry loading more'}
      </Text>
    </Pressable>
  );
}
