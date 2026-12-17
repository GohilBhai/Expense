import React, { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { from12h, MONTH_NAMES, monthGrid, prettyTime, to12h, WEEKDAYS } from '../domain/calendar';
import { addDays, addMonths, dayName, longDate, nowTime, today } from '../domain/dates';
import { useTheme } from '../theme';
import { Button, IconName, Sheet, Txt } from './ui';
import { Press3D, useReducedMotion } from './three';

/** Seven days per row, always on a single line, whatever the screen width. */
const weeksOf = (days: string[]) => Array.from({ length: Math.ceil(days.length / 7) }, (_, i) => days.slice(i * 7, i * 7 + 7));

/** Month view. Swipe or use the arrows; tap the title to jump to any month or year. */
export function Calendar({ value, onSelect, marks, min, max }: { value: string; onSelect: (d: string) => void; marks?: Record<string, string[]>; min?: string; max?: string }) {
  const t = useTheme();
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(`${(value || today()).slice(0, 7)}-01`);
  const [jump, setJump] = useState(false);
  const slide = useRef(new Animated.Value(0)).current;
  useEffect(() => { if (value) setShown(`${value.slice(0, 7)}-01`); }, [value]);
  const year = Number(shown.slice(0, 4)), month = Number(shown.slice(5, 7)) - 1;

  const move = (n: number) => {
    setShown((s) => addMonths(s, n));
    if (reduced) return;
    slide.setValue(n > 0 ? 1 : -1);
    Animated.spring(slide, { toValue: 0, useNativeDriver: true, speed: 16, bounciness: 3 }).start();
  };
  const swipe = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderRelease: (_, g) => { if (Math.abs(g.dx) > 40) move(g.dx < 0 ? 1 : -1); },
  })).current;

  const arrow = (icon: IconName, label: string, n: number) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => move(n)} style={[c.arrow, { backgroundColor: t.sheet }]}>
      <Ionicons name={icon} size={18} color={t.accent} />
    </Pressable>
  );
  const pill = (label: string, on: boolean, onPress: () => void) => (
    <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={[c.pill, { backgroundColor: on ? t.accent : t.sheet }]}>
      <Txt size={13} bold={on} color={on ? t.onAccent : t.text}>{label}</Txt>
    </Pressable>
  );

  return (
    <View {...swipe.panHandlers}>
      <View style={c.head}>
        {arrow('chevron-back', 'Earlier month', -1)}
        <Pressable accessibilityRole="button" accessibilityLabel="Choose month and year" onPress={() => setJump(!jump)} style={c.title}>
          <Txt bold size={17}>{MONTH_NAMES[month]} {year}</Txt>
          <Ionicons name={jump ? 'chevron-up' : 'chevron-down'} size={16} color={t.sub} />
        </Pressable>
        {arrow('chevron-forward', 'Later month', 1)}
      </View>
      {jump ? (
        <View>
          <View style={c.yearRow}>
            {arrow('play-back', 'Previous year', -12)}<Txt bold size={20}>{year}</Txt>{arrow('play-forward', 'Next year', 12)}
          </View>
          <View style={c.wrap}>
            {MONTH_NAMES.map((name, i) => pill(name.slice(0, 3), i === month, () => { setShown(addMonths(shown, i - month)); setJump(false); }))}
          </View>
        </View>
      ) : (
        <Animated.View style={{ opacity: slide.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.2, 1, 0.2] }), transform: [{ translateX: slide.interpolate({ inputRange: [-1, 1], outputRange: [-48, 48] }) }] }}>
          <View style={c.week}>{WEEKDAYS.map((d) => <View key={d} style={c.cell}><Txt sub size={12} numberOfLines={1}>{d}</Txt></View>)}</View>
          {weeksOf(monthGrid(year, month)).map((days) => (
          <View key={days[0]} style={c.week}>
            {days.map((d) => {
              const on = d === value, outside = Number(d.slice(5, 7)) - 1 !== month;
              const off = (!!min && d < min) || (!!max && d > max);
              return (
                <Pressable key={d} disabled={off} style={c.cell} onPress={() => onSelect(d)}
                  accessibilityRole="button" accessibilityLabel={`${dayName(d)} ${longDate(d)}`} accessibilityState={{ selected: on, disabled: off }}>
                  <View style={[c.day, on && { backgroundColor: t.accent }, !on && d === today() && { borderWidth: 1.5, borderColor: t.accent }]}>
                    <Txt size={14} bold={on} color={on ? t.onAccent : outside || off ? t.sub : t.text} style={{ opacity: outside || off ? 0.45 : 1 }}>{Number(d.slice(8))}</Txt>
                    <View style={c.dots}>{marks?.[d]?.map((color) => <View key={color} style={[c.dot, { backgroundColor: on ? t.onAccent : color }]} />)}</View>
                  </View>
                </Pressable>
              );
            })}
          </View>
          ))}
        </Animated.View>
      )}
    </View>
  );
}

const ITEM = 40;
/** Scroll or tap to choose. */
function Wheel({ items, index, onChange, label }: { items: string[]; index: number; onChange: (i: number) => void; label: string }) {
  const t = useTheme();
  const ref = useRef<ScrollView>(null);
  useEffect(() => {
    const id = setTimeout(() => ref.current?.scrollTo({ y: index * ITEM, animated: false }), 60);
    return () => clearTimeout(id);
  }, []);
  const pick = (i: number) => onChange(Math.max(0, Math.min(items.length - 1, i)));
  return (
    <View style={c.wheel}>
      <View pointerEvents="none" style={[c.band, { backgroundColor: t.sheet }]} />
      <ScrollView ref={ref} nestedScrollEnabled showsVerticalScrollIndicator={false} snapToInterval={ITEM} decelerationRate="fast"
        contentContainerStyle={{ paddingVertical: ITEM }}
        onMomentumScrollEnd={(e) => pick(Math.round(e.nativeEvent.contentOffset.y / ITEM))}
        onScrollEndDrag={(e) => pick(Math.round(e.nativeEvent.contentOffset.y / ITEM))}>
        {items.map((x, i) => (
          <Pressable key={x} accessibilityRole="button" accessibilityLabel={`${label} ${x}`} accessibilityState={{ selected: i === index }}
            onPress={() => { pick(i); ref.current?.scrollTo({ y: i * ITEM, animated: true }); }} style={c.item}>
            <Txt size={i === index ? 22 : 16} bold={i === index} sub={i !== index}>{x}</Txt>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

function TimeWheels({ value, onChange }: { value: string; onChange: (t: string) => void }) {
  const { hour, minute, pm } = to12h(value);
  return (
    <View style={c.wheels}>
      <Wheel label="Hour" items={HOURS} index={hour - 1} onChange={(i) => onChange(from12h(i + 1, minute, pm))} />
      <Txt bold size={22}>:</Txt>
      <Wheel label="Minute" items={MINUTES} index={minute} onChange={(i) => onChange(from12h(hour, i, pm))} />
      <Wheel label="Period" items={['AM', 'PM']} index={pm ? 1 : 0} onChange={(i) => onChange(from12h(hour, minute, i === 1))} />
    </View>
  );
}

/** Tappable field that opens the calendar, with an optional time picker. */
export function DateField({ label, date, time, onChange, clearable, min, max }: { label: string; date: string; time?: string; onChange: (date: string, time: string) => void; clearable?: boolean; min?: string; max?: string }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const [d, setD] = useState(date);
  const [tm, setTm] = useState(time ?? nowTime());
  const [tab, setTab] = useState<'date' | 'time'>('date');
  const show = () => { setD(date || today()); setTm(time ?? nowTime()); setTab('date'); setOpen(true); };
  const text = date ? (date === today() ? 'Today' : date === addDays(today(), -1) ? 'Yesterday' : `${dayName(date).slice(0, 3)}, ${longDate(date)}`) + (time ? `, ${prettyTime(time)}` : '') : 'Any date';
  return (
    <View style={{ marginBottom: 14 }}>
      <Txt sub size={13} style={{ marginBottom: 6 }}>{label}</Txt>
      <Press3D onPress={show} accessibilityRole="button" accessibilityLabel={`${label}: ${text}`}>
        <View style={[c.field, { backgroundColor: t.glassStrong, borderColor: t.border, boxShadow: `0px 6px 16px ${t.shadow}` }]}>
          <Ionicons name="calendar-outline" size={20} color={t.accent} />
          <Txt style={{ flex: 1 }}>{text}</Txt>
          <Ionicons name="chevron-down" size={16} color={t.sub} />
        </View>
      </Press3D>
      <Sheet visible={open} title={label} onClose={() => setOpen(false)}>
        {time !== undefined && (
          <View style={[c.tabs, { backgroundColor: t.glass }]}>
            {(['date', 'time'] as const).map((k) => (
              <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: tab === k }} onPress={() => setTab(k)}
                style={[c.tab, tab === k && { backgroundColor: t.glassStrong, boxShadow: `0px 3px 10px ${t.shadow}` }]}>
                <Txt bold={tab === k} size={14}>{k === 'date' ? longDate(d || today()) : prettyTime(tm)}</Txt>
              </Pressable>
            ))}
          </View>
        )}
        {tab === 'date' && <Txt bold style={{ textAlign: 'center', marginBottom: 8 }}>{dayName(d || today())}, {longDate(d || today())}</Txt>}
        {tab === 'date' && d !== today() && (!min || today() >= min) && (!max || today() <= max) && <Button label="Jump to today" kind="secondary" onPress={() => setD(today())} />}
        {tab === 'date' ? <Calendar value={d} onSelect={setD} min={min} max={max} /> : <TimeWheels value={tm} onChange={setTm} />}
        <View style={{ height: 12 }} />
        <Button label="Done" onPress={() => { onChange(d, tm); setOpen(false); }} />
        {clearable && !!date && <Button label="Clear date" kind="secondary" onPress={() => { onChange('', tm); setOpen(false); }} />}
      </Sheet>
    </View>
  );
}

const c = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  title: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 12 },
  arrow: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  yearRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  pill: { width: '30%', minHeight: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row' },
  cell: { flex: 1, height: 46, alignItems: 'center', justifyContent: 'center' },
  day: { width: 40, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: 3, height: 5 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  wheels: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, marginVertical: 24 },
  wheel: { width: 72, height: ITEM * 3 },
  band: { position: 'absolute', top: ITEM, left: 0, right: 0, height: ITEM, borderRadius: 12 },
  item: { height: ITEM, alignItems: 'center', justifyContent: 'center' },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 16, paddingHorizontal: 16, minHeight: 52 },
  tabs: { flexDirection: 'row', borderRadius: 16, padding: 4, marginBottom: 12 },
  tab: { flex: 1, minHeight: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
