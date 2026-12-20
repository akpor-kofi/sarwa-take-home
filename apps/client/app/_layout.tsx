import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { View, Platform } from 'react-native';
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { useTheme } from '@/shared/ui';
import { layout } from '@/shared/ui/foundations';

export default function Layout() {
  const theme = useTheme();
  const [ready, error] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <View
        style={{
          flex: 1,
          alignSelf: 'center',
          width: '100%',
          maxWidth: Platform.OS === 'web' ? layout.maxWidth : undefined,
        }}
      >
        {(ready || error) && (
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: theme.bg },
              gestureEnabled: true,
              // Swipe back from anywhere. iOS 26 does this by default, earlier versions don't.
              fullScreenGestureEnabled: true,
              animation: 'slide_from_right',
            }}
          />
        )}
      </View>
    </GestureHandlerRootView>
  );
}
