/** 3D building blocks: surfaces, motion, orbs and extruded charts. */
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, PressableProps, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Path, RadialGradient, Stop } from 'react-native-svg';

/** Light: plump clay with an inner highlight. Dark: metal edge with a deep drop shadow. */
export const raised = (t: { dark?: boolean; glass: string; border: string; edge: string; shadow: string }) => ({
  backgroundColor: t.glass,
  borderColor: t.border,
  borderWidth: 1,
  boxShadow: t.dark
    ? `0px 14px 24px ${t.shadow}, inset 0px 1px 0px rgba(217,178,106,0.30)`
    : `inset -3px -4px 9px rgba(124,92,255,0.10), inset 3px 3px 7px rgba(255,255,255,0.95), 0px 12px 22px ${t.shadow}`,
})

/** Lightens (+) or darkens (-) a #RRGGBB colour. */
export function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(amount < 0 ? c * (1 + amount) : c + (255 - c) * amount);
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map((c) => mix(c).toString(16).padStart(2, '0')).join('')}`;
}

/** True when Android's "remove animations" setting is on. */
export function useReducedMotion() {
  const [reduced, set] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled?.()?.then(set, () => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', set);
    return () => sub?.remove();
  }, []);
  return reduced;
}

function useEntrance(duration = 420, delay = 0) {
  const v = useRef(new Animated.Value(0)).current;
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) return v.setValue(1);
    const a = Animated.timing(v, { toValue: 1, duration, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [reduced]);
  return v;
}

/** Gentle fade and lift, optionally staggered. */
export function Rise({ children, style, delay = 0 }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; delay?: number }) {
  const v = useEntrance(360, delay);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** Springs down slightly when touched. */
export function Press3D({ children, style, ...props }: Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(1)).current;
  const to = (x: number) => Animated.spring(v, { toValue: x, useNativeDriver: true, speed: 30, bounciness: 4 }).start();
  return (
    <Pressable {...props} style={style} onPressIn={() => to(0.97)} onPressOut={() => to(1)}>
      <Animated.View style={{ transform: [{ scale: v }] }}>{children}</Animated.View>
    </Pressable>
  );
}

/** Animates a bar's width from 0 to `to` percent. */
export function Grow({ to, children }: { to: number; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: to, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [to]);
  return <Animated.View style={{ height: '100%', width: v.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) }}>{children}</Animated.View>;
}

/** Glossy sphere. */
export function Orb({ size, color, style, children }: { size: number; color: string; style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  const id = `orb${size}${color.slice(1)}`;
  return (
    <View pointerEvents="none" style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id={id} cx="35%" cy="30%" r="75%">
            <Stop offset="0" stopColor={shade(color, 0.75)} /><Stop offset="0.5" stopColor={color} /><Stop offset="1" stopColor={shade(color, -0.45)} />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
      </Svg>
      {children}
    </View>
  );
}

export interface Slice { value: number; color: string; label: string }

/** Extruded pie chart drawn in layers; the selected slice lifts. */
export function Pie3D({ data, selected = -1, onSelect }: { data: Slice[]; selected?: number; onSelect?: (i: number) => void }) {
  const v = useEntrance(600);
  const W = 260, RX = 110, RY = 64, DEPTH = 24, CX = W / 2, CY = 82;
  const total = data.reduce((n, d) => n + d.value, 0);
  if (!total) return null;
  let from = -Math.PI / 2;
  const slices = data.map((d, i) => {
    // Slightly under a full turn, because an SVG arc cannot start and end on the same point.
    const sweep = Math.min((d.value / total) * Math.PI * 2, Math.PI * 2 - 0.001);
    const a = from, b = from + sweep;
    from = b;
    const p = (angle: number) => `${CX + RX * Math.cos(angle)},${CY + RY * Math.sin(angle)}`;
    return { ...d, i, mid: (a + b) / 2, path: `M${CX},${CY} L${p(a)} A${RX},${RY} 0 ${sweep > Math.PI ? 1 : 0} 1 ${p(b)} Z` };
  }).sort((x, y) => Math.sin(x.mid) - Math.sin(y.mid));
  return (
    <Animated.View accessible accessibilityLabel={`Pie chart. ${data.map((d) => `${d.label} ${Math.round((d.value * 100) / total)} percent`).join(', ')}.`}
      style={{ alignItems: 'center', opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] }}>
      <Svg width={W} height={CY + RY + DEPTH + 14}>
        <Ellipse cx={CX} cy={CY + DEPTH + 6} rx={RX + 6} ry={RY} fill="#000" opacity={0.1} />
        {slices.map((s) => {
          const lift = s.i === selected ? 12 : 0;
          return (
            <G key={s.i} transform={`translate(0 ${-lift})`} onPress={onSelect ? () => onSelect(s.i) : undefined}>
              {Array.from({ length: DEPTH / 2 }, (_, k) => <Path key={k} d={s.path} transform={`translate(0 ${DEPTH - k * 2})`} fill={shade(s.color, -0.35)} />)}
              <Path d={s.path} fill={s.color} stroke={shade(s.color, 0.45)} strokeWidth={1.2} />
            </G>
          );
        })}
      </Svg>
    </Animated.View>
  );
}

/** Thick ring gauge with a highlight. */
export function Donut({ percent, color, size = 92, children }: { percent: number; color: string; size?: number; children?: React.ReactNode }) {
  const r = size / 2 - 9, c = 2 * Math.PI * r, filled = (Math.max(0, Math.min(percent, 100)) / 100) * c;
  const arc = { cx: size / 2, r, fill: 'none', strokeLinecap: 'round' as const, strokeDasharray: `${filled} ${c}`, rotation: -90, originX: size / 2 };
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="#8A90AA" strokeOpacity={0.22} strokeWidth={12} fill="none" />
        {filled > 0 && <Circle {...arc} cy={size / 2 + 3} originY={size / 2 + 3} stroke={shade(color, -0.4)} strokeWidth={12} />}
        {filled > 0 && <Circle {...arc} cy={size / 2} originY={size / 2} stroke={color} strokeWidth={12} />}
        {filled > 0 && <Circle {...arc} cy={size / 2 - 2} originY={size / 2 - 2} stroke="#FFFFFF" strokeOpacity={0.35} strokeWidth={3} />}
      </Svg>
      {children}
    </View>
  );
}
