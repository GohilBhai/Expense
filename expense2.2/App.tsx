import React, { useEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from './src/state/store';
import { openDb } from './src/db/expoDb';
import { processRecurring } from './src/db/repo';
import { today } from './src/domain/dates';
import { hasPin } from './src/services/security';
import { useTheme } from './src/theme';
import { fetchUpdateQuietly } from './src/services/updates';
import { Background, IconName, Txt } from './src/components/ui';
import { ToastHost } from './src/components/toast';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import Home from './src/screens/Home';
import Transactions from './src/screens/Transactions';
import TxnForm from './src/screens/TxnForm';
import Budgets from './src/screens/Budgets';
import Reports from './src/screens/Reports';
import { Accounts, Categories } from './src/screens/Manage';
import Recurring from './src/screens/Recurring';
import { Backup, Info, Menu, Notifications, Security } from './src/screens/Settings';
import Family from './src/screens/Family';
import ExportReport from './src/screens/ExportReport';
import { Lock, Onboarding } from './src/screens/Gate';
import type { Routes } from './src/navigation/types';

const Stack = createNativeStackNavigator<Routes>();
const Tab = createBottomTabNavigator();
const LOCK_AFTER_MS = 30_000;
const Nothing = () => null;

function Tabs() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const icon = (name: IconName) => ({ color }: { color: string }) => <Ionicons name={name} size={22} color={color} />;
  return (
    <Tab.Navigator screenOptions={{
      headerShown: false, animation: 'shift', tabBarLabelPosition: 'below-icon', tabBarActiveTintColor: t.accent, tabBarInactiveTintColor: t.sub, tabBarHideOnKeyboard: true,
      tabBarStyle: { backgroundColor: t.glassStrong, borderTopWidth: 0, boxShadow: `0px -6px 20px ${t.shadow}`, borderTopLeftRadius: 26, borderTopRightRadius: 26, height: 66 + insets.bottom, paddingTop: 6 },
    }}>
      <Tab.Screen name="Home" component={Home} options={{ tabBarIcon: icon('home-outline') }} />
      <Tab.Screen name="Transactions" component={Transactions} options={{ tabBarIcon: icon('wallet-outline'), tabBarLabel: 'History' }} />
      <Tab.Screen name="Add" component={Nothing}
        options={{ tabBarLabel: () => null, tabBarAccessibilityLabel: 'Add transaction', tabBarIcon: () => (
          <View style={{ width: 56, height: 56, borderRadius: 28, marginTop: 8, backgroundColor: t.cta[1], alignItems: 'center', justifyContent: 'center', boxShadow: `0px 8px 18px ${t.ctaShadow}, inset 0px 2px 3px rgba(255,255,255,0.45)` }}>
            <Ionicons name="add" size={30} color={t.onCta} />
          </View>) }}
        listeners={({ navigation }) => ({ tabPress: (e) => { e.preventDefault(); navigation.navigate('TxnForm'); } })} />
      <Tab.Screen name="Budgets" component={Budgets} options={{ tabBarIcon: icon('speedometer-outline') }} />
      <Tab.Screen name="Reports" component={Reports} options={{ tabBarIcon: icon('pie-chart-outline'), tabBarLabel: 'Statistic' }} />
    </Tab.Navigator>
  );
}

function Root() {
  const t = useTheme();
  const { ready, error, settings, init, mutate } = useStore();
  const [locked, setLocked] = useState<boolean | null>(null);
  const [covered, setCovered] = useState(false);
  const left = useRef(0);

  useEffect(() => {
    init(openDb);
    hasPin().then(setLocked, () => setLocked(true));
    const sub = AppState.addEventListener('change', (state) => {
      setCovered(state !== 'active');
      if (state === 'background') left.current = Date.now();
      if (state === 'active' && left.current) {
        fetchUpdateQuietly();
        if (Date.now() - left.current > LOCK_AFTER_MS) hasPin().then((p) => p && setLocked(true));
        left.current = 0;
        if (useStore.getState().ready) mutate((db) => processRecurring(db, today())).catch(() => {});
      }
    });
    return () => sub.remove();
  }, []);

  if (error || !ready || locked === null)
    return <Background><View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}><Txt bold size={20}>{error ?? 'ExpenseFlow'}</Txt></View></Background>;
  if (settings.onboarded !== '1') return <Onboarding />;
  if (locked) return <Lock onUnlock={() => setLocked(false)} />;

  return (
    <View style={{ flex: 1 }}>
      <StatusBar style={t.dark ? 'light' : 'dark'} />
      <NavigationContainer theme={{ ...DefaultTheme, dark: t.dark, colors: { ...DefaultTheme.colors, background: t.bg[1], card: t.sheet, text: t.text, primary: t.accent } }}>
        <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
          <Stack.Screen name="Tabs" component={Tabs} />
          <Stack.Screen name="TxnForm" component={TxnForm} options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="Menu" component={Menu} />
          <Stack.Screen name="Accounts" component={Accounts} />
          <Stack.Screen name="Categories" component={Categories} />
          <Stack.Screen name="Recurring" component={Recurring} />
          <Stack.Screen name="Notifications" component={Notifications} />
          <Stack.Screen name="Security" component={Security} />
          <Stack.Screen name="Backup" component={Backup} />
          <Stack.Screen name="Family" component={Family} />
          <Stack.Screen name="ExportReport" component={ExportReport} />
          <Stack.Screen name="Info" component={Info} />
        </Stack.Navigator>
      </NavigationContainer>
      <ToastHost />
      {covered && <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: t.bg[0] }} />}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ErrorBoundary><Root /></ErrorBoundary>
    </SafeAreaProvider>
  );
}
