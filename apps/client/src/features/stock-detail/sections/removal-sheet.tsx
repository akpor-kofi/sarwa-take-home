import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { WatchItem } from '@/shared/data/types';
import { money } from '@/shared/format/money';
import { ActionButton } from '@/shared/ui/ActionButton';
import { useTheme } from '@/shared/ui';
import { fixed, font, layout, radius, space, typography } from '@/shared/ui/foundations';

const savedDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'America/New_York',
});

type Props = {
  name: string;
  item: WatchItem;
  onClose: () => void;
  onRemove: () => void;
};

export function RemovalSheet({ name, item, onClose, onRemove }: Props) {
  const t = useTheme();
  const reduced = useReducedMotion();
  const { bottom, top } = useSafeAreaInsets();
  return (
    <Modal transparent animationType={reduced ? 'none' : 'slide'} onRequestClose={onClose}>
      <View style={[styles.overlay, { paddingTop: top + 12 }]}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={onClose} />
        <ScrollView
          accessibilityViewIsModal
          alwaysBounceVertical={false}
          style={[styles.sheet, { backgroundColor: t.bg }]}
          contentContainerStyle={{ paddingBottom: Math.max(32, bottom + 10) }}
        >
          <View style={[styles.handle, { backgroundColor: t.muted }]} />
          <Text accessibilityRole="header" style={[styles.heading, { color: t.ink }]}>
            Remove {name} from Watchlist?
          </Text>
          <Text style={[styles.body, { color: t.muted }]}>
            You added {item.symbol} at {money(item.referencePriceMinor)} on{' '}
            {savedDate.format(new Date(item.addedAt))}. Adding it again will reset the date and
            price used for “Since added”.
          </Text>
          <ActionButton label="Keep on Watchlist" variant="secondary" onPress={onClose} />
          <ActionButton
            label={`Remove ${name}`}
            variant="destructive"
            onPress={onRemove}
            style={{ marginTop: 6 }}
          />
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: fixed.sheetOverlay,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    flexGrow: 0,
    width: '100%',
    maxWidth: layout.maxWidth,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: layout.gutter,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 8,
    opacity: 0.3,
    alignSelf: 'center',
    marginTop: space.md,
    marginBottom: space.xl,
  },
  heading: { fontFamily: font.semibold, fontSize: 22, lineHeight: 30, letterSpacing: -0.8 },
  body: {
    ...typography.body,
    letterSpacing: -0.25,
    marginTop: 10,
    marginBottom: space.xl,
  },
});
