import { StyleSheet } from 'react-native';
import { font, layout, radius, space, typography } from '@/shared/ui/foundations';

// Vertical positions are measured from the bottom of the status bar.
export const CAPSULE_LIFT = 22;
export const HEADER_LIFT = 26;
export const HEADER_ALL = 129;
export const HEADER_WATCHLIST = 180;
export const styles = StyleSheet.create({
  root: { flex: 1 },
  pages: { flex: 1, overflow: 'hidden' },
  header: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2 },
  // Sits under the shared header, above the watchlist.
  strip: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1 },
  title: {
    position: 'absolute',
    left: layout.gutter,
    ...typography.screenTitle,
  },
  connecting: {
    position: 'absolute',
    left: 66,
    right: 66,
    height: 47,
    alignItems: 'center',
    justifyContent: 'center',
  },
  surface: {
    position: 'absolute',
    left: layout.gutter,
    right: layout.gutter,
    borderRadius: radius.control,
    overflow: 'hidden',
  },
  open: { position: 'absolute', right: 0, top: 0, bottom: 0, width: layout.controlHeight },
  icon: { position: 'absolute', top: 0, bottom: 0, width: 20, justifyContent: 'center' },
  back: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 46 },
  capsule: { position: 'absolute', left: layout.gutter, right: layout.gutter },
  period: {
    position: 'absolute',
    left: layout.gutter,
    right: layout.gutter,
    height: layout.controlHeight,
    flexDirection: 'row',
  },
  periodButton: {
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    height: layout.controlHeight,
  },
  breadth: { flexShrink: 1, fontFamily: font.regular, fontSize: 14, lineHeight: 17 },
  breadthPeriod: { fontFamily: font.semibold },
  bars: {
    position: 'absolute',
    left: layout.gutter,
    right: layout.gutter,
    height: 4,
    flexDirection: 'row',
    gap: 3,
  },
  bar: { height: 4, borderRadius: 2 },
  divider: {
    position: 'absolute',
    left: layout.gutter,
    right: layout.gutter,
    bottom: 0,
    height: 1,
  },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 3 },
  menu: {
    position: 'absolute',
    left: 96,
    width: 193,
    height: 108,
    borderRadius: 18,
    borderWidth: 1,
    zIndex: 4,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  option: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: layout.actionHeight,
    paddingLeft: 17,
    paddingRight: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  optionLabel: { ...typography.supporting },
  optionChosen: { fontFamily: font.semibold },
  menuDivider: { position: 'absolute', left: 15, width: 161, top: 53, height: 1 },
  notice: { alignItems: 'center', paddingTop: 72, paddingHorizontal: 32, gap: space.md },
  noticeText: { ...typography.supporting, lineHeight: 22, textAlign: 'center' },
  retry: { ...typography.action },
});
