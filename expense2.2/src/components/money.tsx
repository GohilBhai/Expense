import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, LinearGradient as Grad, Path, Stop } from 'react-native-svg';
import { gradients, useTheme } from '../theme';
import { Orb, Press3D, Rise } from './three';
import { useMoney, useStore } from '../state/store';
import { accountBalances } from '../domain/calc';
import { longDate, today } from '../domain/dates';
import type { Txn } from '../db/types';
import { IconName, Row, Txt } from './ui';

/** Swipeable glossy account cards with page dots. */
export function AccountCards({ onPress }: { onPress: (id: string) => void }) {
  const { accounts, txns } = useStore();
  const money = useMoney();
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  const list = accounts.filter((a) => !a.archived);
  const balances = accountBalances(accounts, txns, today());
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ marginBottom: 12 }}>
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}>
        {list.map((a, i) => (
          <Press3D key={a.id} style={{ width, paddingHorizontal: 6, paddingTop: 6, paddingBottom: 20 }} onPress={() => onPress(a.id)} accessibilityRole="button" accessibilityLabel={`${a.name}, balance ${money(balances[a.id])}`}>
            <Rise>
              <LinearGradient colors={gradients[i % gradients.length]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                style={[s.card, { boxShadow: `0px 6px 0px ${gradients[i % gradients.length][0]}, 0px 14px 22px ${t.shadow}, inset 0px 2px 3px rgba(255,255,255,0.45)` }]}>
                <Orb size={120} color={gradients[i % gradients.length][1]} style={{ position: 'absolute', right: -28, top: -34, opacity: 0.75 }} />
                <Orb size={46} color="#F08A2C" style={{ position: 'absolute', right: 70, top: 62 }} />
                <View><Text style={s.name}>{a.name}</Text><Text style={s.kind}>{a.kind.toUpperCase()}</Text></View>
                <View><Text style={s.kind}>Balance</Text><Text style={s.balance} numberOfLines={1} adjustsFontSizeToFit>{money(balances[a.id])}</Text></View>
              </LinearGradient>
            </Rise>
          </Press3D>
        ))}
      </ScrollView>
      <View style={s.dots}>
        {list.map((a, i) => <View key={a.id} style={{ height: 8, width: i === page ? 24 : 8, borderRadius: 4, backgroundColor: t.accent, opacity: i === page ? 0.7 : 0.3 }} />)}
      </View>
    </View>
  );
}

export function TxnRow({ txn, onPress }: { txn: Txn; onPress?: () => void }) {
  const { categories, accounts } = useStore();
  const money = useMoney();
  const t = useTheme();
  const cat = categories.find((c) => c.id === txn.categoryId);
  const acc = (id: string | null) => accounts.find((a) => a.id === id)?.name ?? '';
  const title = txn.description || cat?.name || 'Transfer';
  const sub = txn.type === 'transfer' ? `${acc(txn.accountId)} → ${acc(txn.toAccountId)}` : `${cat?.name} · ${acc(txn.accountId)}`;
  const sign = txn.type === 'income' ? '+' : txn.type === 'expense' ? '-' : '';
  return (
    <Row icon={(cat?.icon ?? 'swap-horizontal') as IconName} iconColor={cat?.color ?? t.accent} title={title}
      subtitle={`${sub} · ${longDate(txn.date)}`} value={sign + money(txn.amount)}
      valueColor={txn.type === 'income' ? t.success : txn.type === 'expense' ? t.error : t.text} onPress={onPress} />
  );
}

/** Smooth line with tap-to-inspect tooltip. */
export function LineChart({ data }: { data: { label: string; total: number }[] }) {
  const t = useTheme();
  const money = useMoney();
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const H = 160, PAD = 12;
  const max = Math.max(1, ...data.map((d) => d.total));
  const step = data.length > 1 ? (width - PAD * 2) / (data.length - 1) : 0;
  const pts = data.map((d, i) => [PAD + i * step, H - PAD - (d.total / max) * (H - PAD * 2)]);
  // Horizontal control points keep the curve from dipping below zero.
  const line = pts.map(([x, y], i) => i === 0 ? `M${x},${y}` : `C${x - step / 2},${pts[i - 1][1]} ${x - step / 2},${y} ${x},${y}`).join(' ');
  const sel = picked !== null && picked < data.length ? picked : data.reduce((b, d, i) => (d.total > data[b].total ? i : b), 0);
  const peak = data.reduce((b, d) => (d.total > b.total ? d : b), data[0]);
  return (
    <View accessible accessibilityLabel={`Line chart. Highest: ${money(peak.total)} on ${peak.label}.`}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Txt bold style={{ textAlign: 'center' }}>{data[sel].label}: {money(data[sel].total)}</Txt>
      {width > 0 && (
        <Pressable onPress={(e) => setPicked(Math.max(0, Math.min(data.length - 1, Math.round((e.nativeEvent.locationX - PAD) / step))))}>
          <View pointerEvents="none">
            <Svg width={width} height={H}>
              <Defs><Grad id="fill" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={t.accent} stopOpacity={0.25} /><Stop offset="1" stopColor={t.accent} stopOpacity={0} /></Grad></Defs>
              <Path d={`${line} L${pts[pts.length - 1][0]},${H} L${pts[0][0]},${H} Z`} fill="url(#fill)" />
              <Path d={line} stroke={t.accent} strokeWidth={2.5} fill="none" />
              <Circle cx={pts[sel][0]} cy={pts[sel][1]} r={5} fill={t.accent} stroke="#fff" strokeWidth={2} />
            </Svg>
          </View>
        </Pressable>
      )}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {[0, Math.floor(data.length / 2), data.length - 1].map((i) => <Txt key={i} sub size={11}>{data[i].label}</Txt>)}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 26, padding: 24, minHeight: 172, justifyContent: 'space-between', overflow: 'hidden' },
  name: { color: '#fff', fontSize: 18, fontWeight: '600' },
  kind: { color: '#fff', fontSize: 12, marginTop: 2 },
  balance: { color: '#fff', fontSize: 32, fontWeight: '800', textShadowColor: 'rgba(0,0,0,0.3)', textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 2 },
  dots: { flexDirection: 'row', gap: 8, justifyContent: 'center', marginTop: 12 },
});
