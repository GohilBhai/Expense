import React, { useEffect, useRef, useState } from 'react';
import { Alert, Animated, KeyboardAvoidingView, Modal as RNModal, Pressable, ScrollView, StyleProp, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { radius, space, useTheme } from '../theme';
import { isEmojiIcon } from '../domain/icons';
import { Grow, Orb, Press3D, raised, Rise, shade, useReducedMotion } from './three';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

/** A category icon: a built-in symbol, or an emoji the user chose. */
export function CatIcon({ name, size, color }: { name: string; size: number; color: string }) {
  return isEmojiIcon(name)
    ? <Text allowFontScaling={false} style={{ fontSize: size * 0.95, lineHeight: size * 1.25, includeFontPadding: false }}>{name}</Text>
    : <Ionicons name={name as IconName} size={size} color={color} />;
}

/** Soft studio backdrop for the raised surfaces. */
export function Background({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  return (
    <LinearGradient colors={t.bg} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }}>
      <Orb size={260} color={t.orbs[0]} style={{ position: 'absolute', right: -130, top: -90, opacity: t.dark ? 0.12 : 0.22 }} />
      <Orb size={220} color={t.orbs[1]} style={{ position: 'absolute', left: -120, bottom: 40, opacity: t.dark ? 0.1 : 0.2 }} />
      {children}
    </LinearGradient>
  );
}

export function Screen({ children, title, right, scroll = true, footer }: { children: React.ReactNode; title?: string; right?: React.ReactNode; scroll?: boolean; footer?: React.ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const header = title ? (
    <View style={s.header}>
      <Text accessibilityRole="header" style={[s.title, { color: t.text }]}>{title}</Text>
      {right}
    </View>
  ) : null;
  const pad = { paddingTop: insets.top + space.m, paddingLeft: insets.left + space.l, paddingRight: insets.right + space.l };
  const column: ViewStyle = { width: '100%', maxWidth: 640, alignSelf: 'center' };
  return (
    <Background>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        {scroll ? (
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[pad, { paddingBottom: footer ? 16 : insets.bottom + 40 }]}>
            <View style={column}>{header}{children}</View>
          </ScrollView>
        ) : (
          <View style={[pad, column, { flex: 1 }]}>{header}{children}</View>
        )}
        {footer && <View style={[column, { paddingHorizontal: space.l, paddingTop: space.s, paddingBottom: insets.bottom + space.xs }]}>{footer}</View>}
      </KeyboardAvoidingView>
    </Background>
  );
}

/** Soft raised card. Lists pass `still` so rows do not re-animate while scrolling. */
export function Glass({ children, style, still }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; still?: boolean }) {
  const t = useTheme();
  const card = <View style={[s.glass, raised(t), style]}>{children}</View>;
  return still ? card : <Rise>{card}</Rise>;
}

export function Txt({ children, sub, bold, size = 15, color, style, numberOfLines, adjustsFontSizeToFit, minimumFontScale }: { children: React.ReactNode; sub?: boolean; bold?: boolean; size?: number; color?: string; style?: object; numberOfLines?: number; adjustsFontSizeToFit?: boolean; minimumFontScale?: number }) {
  const t = useTheme();
  return <Text numberOfLines={numberOfLines} adjustsFontSizeToFit={adjustsFontSizeToFit} minimumFontScale={minimumFontScale} style={[{ color: color ?? (sub ? t.sub : t.text), fontSize: size, fontWeight: bold ? '700' : '400' }, style]}>{children}</Text>;
}

export function Button({ label, onPress, kind = 'primary', disabled, icon }: { label: string; onPress: () => unknown; kind?: 'primary' | 'secondary' | 'danger'; disabled?: boolean; icon?: IconName }) {
  const t = useTheme();
  const [busy, setBusy] = useState(false);
  const color = kind === 'primary' ? t.onCta : kind === 'danger' ? t.error : t.accent;
  return (
    <Press3D
      accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled || busy }}
      disabled={disabled || busy}
      onPress={async () => {
        // Ignores repeat taps while saving, so nothing is submitted twice.
        setBusy(true);
        try { await onPress(); } catch (e) { Alert.alert('Could not complete', e instanceof Error ? e.message : 'Please try again.'); } finally { setBusy(false); }
      }}
      style={{ marginBottom: space.m, opacity: disabled || busy ? 0.5 : 1 }}
    >
      <LinearGradient colors={kind === 'primary' ? t.cta : [t.glassStrong, t.glass]}
        style={[s.button, { boxShadow: kind === 'primary' ? `0px 10px 22px ${t.ctaShadow}, inset 0px 2px 3px rgba(255,255,255,0.45)` : `0px 6px 16px ${t.shadow}` }]}>
        {icon && <Ionicons name={icon} size={18} color={color} />}
        <Text style={{ color, fontWeight: '700', fontSize: 15 }}>{label}</Text>
      </LinearGradient>
    </Press3D>
  );
}

export function IconButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Press3D accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>
      <View style={[s.iconButton, raised(t)]}><Ionicons name={icon} size={22} color={t.accent} /></View>
    </Press3D>
  );
}

export function Input({ label, big, ...props }: TextInputProps & { label: string; big?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ marginBottom: space.m }}>
      <Txt sub size={13} style={{ marginBottom: 4 }}>{label}</Txt>
      <TextInput
        accessibilityLabel={label} placeholderTextColor={t.sub} {...props}
        style={[s.input, { color: t.text, backgroundColor: t.glassStrong, borderColor: t.border, boxShadow: `0px 6px 16px ${t.shadow}` }, big && { fontSize: 32, fontWeight: '700' }]}
      />
    </View>
  );
}

export function Chips<T extends string>({ options, value, onChange, label, row }: { options: { value: T; label: string; icon?: IconName }[]; value: T; onChange: (v: T) => void; label?: string; row?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ marginBottom: space.m }}>
      {label && <Txt sub size={13} style={{ marginBottom: 4 }}>{label}</Txt>}
      <Line row={row}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable key={o.value} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(o.value)}
              style={[s.chip, { backgroundColor: on ? t.glassStrong : t.glass, borderColor: on ? t.accent : t.border, boxShadow: `0px 4px 10px ${t.shadow}` }]}>
              {o.icon && <Ionicons name={o.icon} size={16} color={on ? t.accent : t.sub} />}
              <Txt size={13} bold={on} color={on ? t.accent : t.sub}>{o.label}</Txt>
            </Pressable>
          );
        })}
      </Line>
    </View>
  );
}

/** Either wraps onto more lines, or stays on one line that swipes sideways. */
function Line({ row, children }: { row?: boolean; children: React.ReactNode }) {
  return row
    ? <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space.s, paddingVertical: 4 }}>{children}</ScrollView>
    : <View style={s.wrap}>{children}</View>;
}

export function Row({ icon, iconColor, title, subtitle, value, valueColor, onPress }: { icon: IconName | (string & {}); iconColor?: string; title: string; subtitle?: string; value?: string; valueColor?: string; onPress?: () => void }) {
  const t = useTheme();
  return (
    <Press3D onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={[title, subtitle, value].filter(Boolean).join(', ')}>
      <Glass still style={s.row}>
        <LinearGradient colors={[iconColor ?? t.accent, shade(iconColor ?? t.accent, -0.3)]} style={[s.rowIcon, { boxShadow: `0px 4px 8px ${t.shadow}` }]}>
          <CatIcon name={icon} size={19} color="#fff" />
        </LinearGradient>
        <View style={{ flex: 1 }}>
          <Txt numberOfLines={1}>{title}</Txt>
          {!!subtitle && <Txt sub size={12} numberOfLines={1}>{subtitle}</Txt>}
        </View>
        {value ? <Txt bold color={valueColor}>{value}</Txt> : onPress ? <Ionicons name="chevron-forward" size={16} color={t.sub} /> : null}
      </Glass>
    </Press3D>
  );
}

export function Progress({ percent }: { percent: number }) {
  const t = useTheme();
  const colors = percent >= 100 ? (['#B00E18', '#EF4444'] as const) : percent >= 75 ? (['#B4480C', '#F59E0B'] as const) : (['#0B6E78', '#22C38E'] as const);
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.min(percent, 100) }} style={[s.track, { backgroundColor: t.sheet, boxShadow: `inset 0px 2px 5px ${t.shadow}` }]}>
      <Grow to={Math.min(percent, 100)}><LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.fill} /></Grow>
    </View>
  );
}

export function Empty({ icon = 'sparkles-outline', text }: { icon?: IconName; text: string }) {
  const t = useTheme();
  return <Glass style={{ alignItems: 'center', gap: 8, padding: space.xl }}><Orb size={72} color={t.orbs[0]}><Ionicons name={icon} size={30} color={t.onCard} /></Orb><Txt sub style={{ textAlign: 'center' }}>{text}</Txt></Glass>;
}

export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const v = useRef(new Animated.Value(0)).current;
  // Stays mounted while the closing animation runs.
  const [mounted, setMounted] = useState(visible);
  useEffect(() => {
    if (visible) setMounted(true);
    if (reduced) { v.setValue(visible ? 1 : 0); if (!visible) setMounted(false); return; }
    const a = visible
      ? Animated.spring(v, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 2 })
      : Animated.timing(v, { toValue: 0, duration: 200, useNativeDriver: true });
    a.start(({ finished }) => { if (finished && !visible) setMounted(false); });
    return () => a.stop();
  }, [visible, reduced]);
  if (!mounted) return null;
  return (
    <RNModal visible transparent statusBarTranslucent animationType="none" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Animated.View style={[StyleSheet.absoluteFill, s.scrim, { opacity: v }]}>
          <Pressable accessibilityLabel="Dismiss" style={{ flex: 1 }} onPress={onClose} />
        </Animated.View>
        <Animated.View style={[s.sheet, { backgroundColor: t.sheet, paddingBottom: insets.bottom + space.l, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [600, 0] }) }] }]}>
          <View style={[s.grabber, { backgroundColor: t.edge }]} />
          <View style={s.header}><Txt bold size={20}>{title}</Txt><IconButton icon="close" label="Close" onPress={onClose} /></View>
          <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>{children}</ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </RNModal>
  );
}

/** Segmented control with a sliding highlight. */
export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const t = useTheme();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const item = width ? (width - 8) / options.length : 0;
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) x.setValue(index * item);
    else Animated.spring(x, { toValue: index * item, useNativeDriver: true, speed: 18, bounciness: 4 }).start();
  }, [index, item, reduced]);
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={[s.segment, { backgroundColor: t.glass, borderColor: t.border }]}>
      {!!item && <Animated.View style={[s.thumb, { width: item, backgroundColor: t.glassStrong, boxShadow: `0px 4px 12px ${t.shadow}`, transform: [{ translateX: x }] }]} />}
      {options.map((o) => (
        <Pressable key={o.value} accessibilityRole="button" accessibilityState={{ selected: o.value === value }} onPress={() => onChange(o.value)} style={s.segmentItem}>
          <Txt size={14} bold={o.value === value} color={o.value === value ? t.accent : t.sub}>{o.label}</Txt>
        </Pressable>
      ))}
    </View>
  );
}

/** Large tappable icons, four to a row. */
export function IconGrid({ options, value, onChange, label }: { options: { value: string; label: string; icon: string; color: string }[]; value: string; onChange: (v: string) => void; label: string }) {
  const t = useTheme();
  return (
    <View style={{ marginBottom: space.m }}>
      <Txt sub size={13} style={{ marginBottom: 6 }}>{label}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Press3D key={o.value} style={{ width: '25%' }} onPress={() => onChange(o.value)} accessibilityRole="button" accessibilityLabel={o.label} accessibilityState={{ selected: on }}>
              <View style={[s.tile, on && { backgroundColor: t.glassStrong, borderColor: o.color, boxShadow: `0px 6px 16px ${t.shadow}` }]}>
                <View style={[s.tileIcon, { backgroundColor: on ? o.color : `${o.color}22` }]}><CatIcon name={o.icon} size={22} color={on ? '#fff' : o.color} /></View>
                <Txt size={11} bold={on} numberOfLines={1}>{o.label}</Txt>
              </View>
            </Press3D>
          );
        })}
      </View>
    </View>
  );
}

export const confirm = (title: string, message: string, action: string, onYes: () => Promise<unknown> | void) =>
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: action, style: 'destructive', onPress: () => { Promise.resolve(onYes()).catch((e) => Alert.alert('Could not complete', e.message)); } },
  ]);

const s = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.l, gap: space.m },
  title: { fontSize: 30, fontWeight: '800', flexShrink: 1 },
  glass: { borderWidth: 1, borderRadius: radius.l, padding: space.l, marginBottom: space.m },
  button: { minHeight: 48, borderRadius: radius.pill, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl, marginBottom: space.s },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  input: { borderWidth: 1, borderRadius: radius.m, paddingHorizontal: space.l, minHeight: 48, fontSize: 16 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  chip: { flexDirection: 'row', gap: 6, alignItems: 'center', borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: space.l, minHeight: 40 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m },
  rowIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  track: { height: 14, borderRadius: 7, overflow: 'hidden', marginVertical: space.s },
  fill: { height: '100%', borderRadius: 7 },
  scrim: { backgroundColor: 'rgba(10,8,30,0.4)' },
  grabber: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 10 },
  segment: { flexDirection: 'row', borderRadius: 18, borderWidth: 1, padding: 4, marginBottom: space.l },
  thumb: { position: 'absolute', top: 4, bottom: 4, left: 3, borderRadius: 14 },
  segmentItem: { flex: 1, minHeight: 42, alignItems: 'center', justifyContent: 'center' },
  tile: { alignItems: 'center', gap: 6, paddingVertical: 10, borderRadius: 18, borderWidth: 1.5, borderColor: 'transparent' },
  tileIcon: { width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  sheet: { maxHeight: '90%', borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: space.l, paddingTop: 10 },
});
