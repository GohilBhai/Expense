import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, Text } from 'react-native';
import { create } from 'zustand';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

interface Toast { id: number; message: string; action?: { label: string; run: () => Promise<unknown> } }
let next = 0;
export const useToast = create<{ toast: Toast | null }>(() => ({ toast: null }));
export const showToast = (message: string, action?: Toast['action']) => useToast.setState({ toast: { id: ++next, message, action } });

/** Brief confirmation above the tab bar, with an optional Undo. */
export function ToastHost() {
  const toast = useToast((s) => s.toast);
  const insets = useSafeAreaInsets();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!toast) return;
    v.setValue(0);
    Animated.spring(v, { toValue: 1, useNativeDriver: true }).start();
    const id = setTimeout(() => useToast.setState({ toast: null }), toast.action ? 6000 : 2200);
    return () => clearTimeout(id);
  }, [toast?.id]);
  if (!toast) return null;
  return (
    <Animated.View accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 86, alignSelf: 'center', maxWidth: 480, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#23263A', borderWidth: 1, borderColor: '#4A5075', boxShadow: '0px 10px 24px rgba(0,0,0,0.3)', borderRadius: 18, paddingHorizontal: 16, minHeight: 52, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] }}>
      <Ionicons name="checkmark-circle" size={20} color="#5EE08A" />
      <Text style={{ color: '#fff', flex: 1 }}>{toast.message}</Text>
      {toast.action && (
        <Pressable accessibilityRole="button" onPress={() => { const a = toast.action!; useToast.setState({ toast: null }); a.run().catch(() => showToast('Could not undo')); }} style={{ padding: 8 }}>
          <Text style={{ color: '#FF8FBE', fontWeight: '700' }}>{toast.action.label}</Text>
        </Pressable>
      )}
    </Animated.View>
  );
}
