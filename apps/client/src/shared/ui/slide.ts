import { Easing } from 'react-native-reanimated';
import { duration } from './foundations';

export const slide = { duration: duration.slide, easing: Easing.out(Easing.cubic) };
