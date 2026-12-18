import { StyleSheet } from 'react-native';

export const regular = 'Inter_400Regular',
  medium = 'Inter_500Medium',
  bold = 'Inter_600SemiBold';
export const styles = StyleSheet.create({
  header: {
    height: 66,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  action: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  info: { paddingHorizontal: 22, paddingTop: 11 },
  company: { flexDirection: 'row', gap: 11, alignItems: 'center', minHeight: 34 },
  name: { flex: 1, fontFamily: medium, fontSize: 18, letterSpacing: -0.4 },
  performance: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 12,
    minHeight: 26,
  },
  pendingReturn: {
    columnGap: 14,
    left: 1,
    top: 4,
  },
  notice: { height: 280, justifyContent: 'center', alignItems: 'center' },
  periods: {
    marginHorizontal: 22,
    marginTop: 21,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  period: { width: '17%', minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  pill: { position: 'absolute', top: 3, width: '17%', height: 38, borderRadius: 20 },
  range: { marginTop: 23, borderTopWidth: 1, marginHorizontal: 22, paddingTop: 17 },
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
