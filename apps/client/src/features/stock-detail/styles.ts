import { StyleSheet } from 'react-native';
import { layout, space, typography } from '@/shared/ui/foundations';

export const styles = StyleSheet.create({
  header: {
    height: 66,
    paddingHorizontal: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  action: {
    width: layout.controlHeight,
    height: layout.controlHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: { paddingHorizontal: layout.gutter, paddingTop: 11 },
  company: { flexDirection: 'row', gap: 11, alignItems: 'center', minHeight: 34 },
  name: { flex: 1, ...typography.company },
  performance: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: space.md,
    minHeight: 26,
  },
  pendingReturn: {
    columnGap: 14,
    left: 1,
    top: 4,
  },
  notice: { height: layout.chartHeight, justifyContent: 'center', alignItems: 'center' },
  range: { marginTop: 23, borderTopWidth: 1, marginHorizontal: layout.gutter, paddingTop: 17 },
  row: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 },
  marker: {
    position: 'absolute',
    top: -6,
    right: -8,
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 3,
  },
});
