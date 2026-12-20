import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { WatchItem } from '@/shared/data/types';
import { money } from '@/shared/format/money';
import { useTheme } from '@/shared/ui';
import { bold, regular } from '../styles';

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
          <Pressable
            accessibilityRole="button"
            style={[styles.action, { backgroundColor: t.track }]}
            onPress={onClose}
          >
            <Text style={[styles.label, { color: t.accent }]}>Keep on Watchlist</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            style={[styles.action, { marginTop: 6 }]}
            onPress={onRemove}
          >
            <Text style={[styles.label, { color: t.dark ? '#FF9696' : '#B73636' }]}>
              Remove {name}
            </Text>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: '#07191255',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    flexGrow: 0,
    width: '100%',
    maxWidth: 520,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingHorizontal: 22,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 8,
    opacity: 0.3,
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 24,
  },
  heading: { fontFamily: bold, fontSize: 22, lineHeight: 30, letterSpacing: -0.8 },
  body: {
    fontFamily: regular,
    fontSize: 16,
    lineHeight: 23,
    letterSpacing: -0.25,
    marginTop: 10,
    marginBottom: 24,
  },
  action: { minHeight: 50, justifyContent: 'center', borderRadius: 25, padding: 10 },
  label: { fontFamily: bold, fontSize: 15, textAlign: 'center' },
});
