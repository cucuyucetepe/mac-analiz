import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useTheme } from '../lib/theme';

export default function Layout() {
  const c = useTheme();
  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{
        headerStyle: { backgroundColor: c.bg }, headerTintColor: c.accent, headerTitleStyle: { color: c.ink },
        headerShadowVisible: false, contentStyle: { backgroundColor: c.bg }, headerBackButtonDisplayMode: 'minimal',
      }}>
        <Stack.Screen name="index" options={{ headerShown: false, title: 'Bülten' }} />
        <Stack.Screen name="mac/[id]" options={{ title: 'Maç analizi' }} />
        <Stack.Screen name="guclu" options={{ title: 'En güçlü tahminler' }} />
        <Stack.Screen name="kupon" options={{ title: 'Kuponlar' }} />
        <Stack.Screen name="puan" options={{ title: 'Puan durumu' }} />
        <Stack.Screen name="model" options={{ title: 'Model karnesi' }} />
      </Stack>
    </>
  );
}
