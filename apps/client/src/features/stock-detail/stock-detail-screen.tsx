import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Star } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { useConnecting, useMarket, useStock } from '@/shared/hooks/use-market';
import { Connecting } from '@/shared/ui/Connecting';
import { useTheme } from '@/shared/ui';
import { Placeholder } from './sections/loading';
import { RemovalSheet } from './sections/removal-sheet';
import { Quote } from './sections/quote';
import { DayRange } from './sections/day-range';
import { styles } from './styles';
import { duration, fixed, typography } from '@/shared/ui/foundations';

export function StockDetailScreen() {
  const params = useLocalSearchParams<{ symbol: string }>();
  const symbol = /^[A-Za-z0-9.-]{1,12}$/.test(params.symbol) ? params.symbol.toUpperCase() : '';
  const router = useRouter();
  const { stock, loading, retry } = useStock(symbol);
  const connecting = useConnecting();
  const { watchlist, setSaved } = useMarket();
  const [removing, setRemoving] = useState<string | null>(null);
  const saved = watchlist.find((item) => item.symbol === symbol);
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: Math.max(44, insets.top) }}>
      <View style={styles.header}>
        <Pressable
          accessibilityLabel="Back to Markets"
          accessibilityRole="button"
          style={styles.action}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        >
          <ArrowLeft size={24} color={t.ink} />
        </Pressable>
        {connecting && stock ? (
          <Connecting />
        ) : (
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
            style={{ color: t.ink, ...typography.navigationTitle }}
          >
            {symbol}
          </Text>
        )}
        {!stock ? (
          <View style={styles.action}>{loading && <Placeholder width={21} height={21} />}</View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: !!saved }}
            accessibilityLabel={saved ? 'Remove from Watchlist' : 'Add to Watchlist'}
            style={styles.action}
            onPress={() => (saved ? setRemoving(symbol) : setSaved(stock, true))}
          >
            <Animated.View
              key={String(!!saved)}
              entering={reduced || !saved ? undefined : ZoomIn.duration(duration.star)}
            >
              <Star
                size={23}
                strokeWidth={1.8}
                color={saved ? fixed.star : t.ink}
                fill={saved ? fixed.star : 'transparent'}
              />
            </Animated.View>
          </Pressable>
        )}
      </View>
      {stock && saved && removing === symbol && (
        <RemovalSheet
          name={stock.name}
          item={saved}
          onClose={() => setRemoving(null)}
          onRemove={() => {
            setRemoving(null);
            setSaved(stock, false);
          }}
        />
      )}
      {stock || loading ? (
        <ScrollView
          alwaysBounceVertical={false}
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 28) }}
        >
          <Quote key={symbol} stock={stock} />
          <DayRange stock={stock} />
        </ScrollView>
      ) : (
        <Pressable onPress={retry} disabled={!symbol} style={styles.notice}>
          <Text style={{ color: t.muted }}>
            {symbol ? 'Stock unavailable · Retry' : 'Stock unavailable'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
