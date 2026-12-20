import { Pressable, Text, View } from 'react-native';
import type { Market } from '@/shared/data/types';
import { useTheme } from '@/shared/ui';
import { space } from '@/shared/ui/foundations';
import { Trace } from '@/shared/ui/Trace';
import { Unavailable } from '@/shared/ui/Unavailable';
import type { Tab } from '../hooks/use-markets';
import { styles } from '../styles';
import { EmptyWatchlist } from './empty-watchlist';
import { Skeletons } from './stock-skeletons';

type Props = { market: Market; tab: Tab; term: string; onBrowse: () => void };

export function EmptyList({ market, tab, term, onBrowse }: Props) {
  const t = useTheme();
  if (tab === 'watchlist') {
    if (!market.watchlist.length) return <EmptyWatchlist onBrowse={onBrowse} />;
    if (!term) return <Skeletons count={Math.min(market.watchlist.length, 8)} />;
  } else {
    if (market.loading) return <Skeletons />;
    if (!term && market.error)
      return <Unavailable retry={market.refresh} offline={market.status !== 'online'} />;
  }
  const error = tab === 'all' && market.error;
  if (!error && !term) return null;
  return (
    <View style={styles.notice}>
      <Text style={[styles.noticeText, { color: t.muted }]}>
        {error || `No stocks match “${term}”`}
      </Text>
      {error ? (
        <Pressable accessibilityRole="button" onPress={market.refresh} hitSlop={12}>
          <Text style={[styles.retry, { color: t.emphasis }]}>Try again</Text>
        </Pressable>
      ) : null}
    </View>
  );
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
