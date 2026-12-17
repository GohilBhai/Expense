import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { currencyOf, startDayOf, useMoney, useScope, useStore } from '../state/store';
import { AccountScope } from '../components/AccountScope';
import { Button, Chips, Empty, Glass, IconButton, Screen, Segmented, Txt } from '../components/ui';
import { DateField } from '../components/calendar';
import { showToast } from '../components/toast';
import { buildReport, MAX_PERIODS, monthRanges, splitRange } from '../domain/report';
import { addMonths, longDate, monthLabel, monthRange, monthShort, today } from '../domain/dates';
import { excelReport } from '../services/excelReport';
import { multiReportHtml, reportHtml } from '../services/report';
import { forgetFolder, MIME, pdfBytes, saveToDevice, shareBytes, sharePdf } from '../services/files';
import { useTheme } from '../theme';
import type { Nav, Routes } from '../navigation/types';
import { everyone } from '../domain/family';

export default function ExportReport() {
  const nav = useNavigation<Nav>();
  const t = useTheme();
  const money = useMoney();
  const { categories, budgets, members, settings } = useStore();
  const { txns, accounts, account } = useScope();
  const params = useRoute<RouteProp<Routes, 'ExportReport'>>().params;
  const [scope, setScope] = useState(params?.scope ?? '');
  const startDay = startDayOf(settings);
  const currency = currencyOf(settings);
  const [mode, setMode] = useState<'month' | 'multi' | 'range'>('month');
  const [picked, setPicked] = useState<string[]>([]);
  const [year, setYear] = useState(() => Number(today().slice(0, 4)));
  const [month, setMonth] = useState(() => params?.month ?? monthRange(today(), startDay).from);
  const [custom, setCustom] = useState(() => monthRange(today(), startDay));
  const [busy, setBusy] = useState('');
  const range = mode === 'month' ? monthRange(month, startDay) : custom;
  const input = { txns, categories, accounts, budgets, startDay, members, ownerName: settings.name, scope, accountName: account?.name };

  // Rebuilt whenever the data or period changes, so exports are always current.
  const result = useMemo(() => {
    if (mode === 'multi') return { report: null, error: '' };
    try { return { report: buildReport(input, range), error: '' }; }
    catch (e) { return { report: null, error: (e as Error).message }; }
  }, [txns, categories, accounts, budgets, members, settings.name, scope, startDay, range.from, range.to, mode]);
  const report = result.report;
  // Android rejects some characters in file names.
  const name = (ext: string) => `ExpenseFlow ${(report?.scopeName ?? '').replace(/[^\p{L}\p{N} _-]/gu, '')} ${range.from} to ${range.to}.${ext}`;
  const groups = [...new Set(members.filter((m) => m.groupName).map((m) => m.groupName))];

  const run = async (key: string, action: () => Promise<unknown>) => {
    setBusy(key);
    // Lets the progress indicator appear before the heavy work starts.
    await new Promise((r) => setTimeout(r, 50));
    try { await action(); } finally { setBusy(''); }
  };
  const download = (kind: 'pdf' | 'xlsx') => run(kind, async () => {
    const data = kind === 'pdf' ? await pdfBytes(reportHtml(report!, currency)) : excelReport(report!, currency);
    if (await saveToDevice(name(kind), data, MIME[kind])) showToast(`${kind === 'pdf' ? 'PDF' : 'Excel file'} saved to your folder`);
  });
  // Month-wise PDF: one section per month, built fresh from the app's data.
  const segments = mode === 'multi' ? monthRanges(picked, startDay) : mode === 'range' ? splitRange(custom, startDay) : [];
  const multi = (share: boolean) => run(share ? 'share-multi' : 'multi', async () => {
    if (!segments.length) throw new Error('Choose at least one month.');
    if (segments.length > MAX_PERIODS) throw new Error(`Choose ${MAX_PERIODS} months or fewer for one PDF.`);
    const reports = segments.map((g) => buildReport(input, g));
    const html = multiReportHtml(reports, currency);
    const file = `ExpenseFlow ${reports[0].scopeName.replace(/[^\p{L}\p{N} _-]/gu, '')} ${segments[0].from} to ${segments[segments.length - 1].to}.pdf`;
    if (share) await sharePdf(file, html);
    else if (await saveToDevice(file, await pdfBytes(html), MIME.pdf)) showToast(`PDF saved with ${reports.length} ${reports.length === 1 ? 'month' : 'months'}`);
  });
  const share = (kind: 'pdf' | 'xlsx') => run(`share-${kind}`, () =>
    kind === 'pdf' ? sharePdf(name('pdf'), reportHtml(report!, currency)) : shareBytes(name('xlsx'), excelReport(report!, currency), MIME.xlsx));

  return (
    <Screen title="Export report" right={<IconButton icon="arrow-back" label="Back" onPress={() => nav.goBack()} />}>
      <AccountScope />
      <Segmented value={mode} onChange={setMode} options={[{ value: 'month', label: 'Month' }, { value: 'multi', label: 'Months' }, { value: 'range', label: 'Range' }]} />
      {members.length > 0 && <Chips label="Report for" value={scope} onChange={setScope} options={[
        { value: '', label: 'Overall' }, { value: 'family', label: 'Family-wise' },
        ...groups.map((g) => ({ value: `group:${g}`, label: `Group: ${g}` })),
        ...everyone(members, settings.name).map((m) => ({ value: m.id, label: m.name })),
      ]} />}
      {mode === 'multi' ? (
        <Glass>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <IconButton icon="chevron-back" label="Previous year" onPress={() => setYear(year - 1)} />
            <Txt bold size={18}>{year}</Txt>
            <IconButton icon="chevron-forward" label="Next year" onPress={() => setYear(year + 1)} />
          </View>
          <Chips label="Quick choice" value="" onChange={(v) => {
            const now = monthRange(today(), startDay).from;
            if (v === 'clear') setPicked([]);
            else if (v === 'year') setPicked(Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}-${String(startDay).padStart(2, '0')}`));
            else setPicked(Array.from({ length: Number(v) }, (_, i) => addMonths(now, -i)));
          }} options={[{ value: '3', label: 'Last 3' }, { value: '6', label: 'Last 6' }, { value: '12', label: 'Last 12' }, { value: 'year', label: `All ${year}` }, { value: 'clear', label: 'Clear' }]} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {Array.from({ length: 12 }, (_, i) => {
              const from = monthRange(`${year}-${String(i + 1).padStart(2, '0')}-${String(startDay).padStart(2, '0')}`, startDay).from;
              const on = picked.some((p) => monthRange(p, startDay).from === from);
              return (
                <Pressable key={from} accessibilityRole="button" accessibilityLabel={monthLabel(from)} accessibilityState={{ selected: on }}
                  onPress={() => setPicked(on ? picked.filter((p) => monthRange(p, startDay).from !== from) : [...picked, from])}
                  style={{ width: '22%', minHeight: 44, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.accent : t.glassStrong, borderColor: on ? t.accent : t.border }}>
                  <Txt bold={on} color={on ? t.onAccent : t.text}>{monthShort(from)}</Txt>
                </Pressable>
              );
            })}
          </View>
          <Txt sub size={13} style={{ marginTop: 10 }}>{segments.length ? `${segments.length} ${segments.length === 1 ? 'month' : 'months'} selected: ${monthLabel(segments[0].from)}${segments.length > 1 ? ` to ${monthLabel(segments[segments.length - 1].from)}` : ''}` : 'Tap months to include. You can choose months from different years.'}</Txt>
        </Glass>
      ) : mode === 'month' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <IconButton icon="chevron-back" label="Previous month" onPress={() => setMonth(addMonths(month, -1))} />
          <View style={{ alignItems: 'center' }}>
            <Txt bold size={18}>{monthLabel(range.from)}</Txt>
            {startDay !== 1 && <Txt sub size={12}>{longDate(range.from)} – {longDate(range.to)}</Txt>}
          </View>
          <IconButton icon="chevron-forward" label="Next month" onPress={() => setMonth(addMonths(month, 1))} />
        </View>
      ) : (
        <>
          <DateField label="From" date={custom.from} onChange={(from) => setCustom((c) => ({ from, to: c.to < from ? from : c.to }))} />
          <DateField label="To" date={custom.to} min={custom.from} onChange={(to) => setCustom((c) => ({ ...c, to }))} />
        </>
      )}
      {mode === 'multi' && (
        <>
          {!!busy && <ActivityIndicator accessibilityLabel="Preparing report" color={t.accent} style={{ marginBottom: 12 }} />}
          <Button label={`Download month-wise PDF${segments.length ? ` (${segments.length})` : ''}`} icon="download-outline" disabled={!!busy || !segments.length} onPress={() => multi(false)} />
          <Button label="Share month-wise PDF" kind="secondary" disabled={!!busy || !segments.length} onPress={() => multi(true)} />
        </>
      )}
      {!report && result.error !== '' && <Empty icon="alert-circle-outline" text={result.error} />}
      {report && (
        <>
          <Glass>
            {([['Income', money(report.summary.income), t.success], ['Expenses', money(report.summary.expense), t.error], ['Net savings', money(report.summary.savings), t.text], ['Transactions', String(report.rows.length), t.text]] as const).map(([k, v, color]) => (
              <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}><Txt sub>{k}</Txt><Txt bold color={color}>{v}</Txt></View>
            ))}
          </Glass>
          {!report.rows.length && <Txt sub style={{ marginBottom: 12 }}>No transactions in this period. You can still export an empty report.</Txt>}
          {!!busy && <ActivityIndicator accessibilityLabel="Preparing report" color={t.accent} style={{ marginBottom: 12 }} />}
          <Button label="Download PDF" icon="download-outline" disabled={!!busy} onPress={() => download('pdf')} />
          <Button label="Download Excel" icon="grid-outline" disabled={!!busy} onPress={() => download('xlsx')} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Button label="Share PDF" kind="secondary" disabled={!!busy} onPress={() => share('pdf')} /></View>
            <View style={{ flex: 1 }}><Button label="Share Excel" kind="secondary" disabled={!!busy} onPress={() => share('xlsx')} /></View>
          </View>
          <Txt sub size={12} style={{ textAlign: 'center', marginVertical: 8 }}>The first download asks you to choose a folder. Later downloads go straight there. Report files are not encrypted.</Txt>
          {mode === 'range' && segments.length > 1 && <Button label={`Month-wise PDF for this range (${segments.length} months)`} kind="secondary" disabled={!!busy} onPress={() => multi(false)} />}
          <Button label="Change download folder" kind="secondary" disabled={!!busy} onPress={async () => { await forgetFolder(); showToast('You will choose a folder on the next download'); }} />
        </>
      )}
    </Screen>
  );
}
