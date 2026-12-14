import React, { useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { currencyOf, startDayOf, useMoney, useStore } from '../state/store';
import { Button, Empty, Glass, IconButton, Screen, Segmented, Txt } from '../components/ui';
import { DateField } from '../components/calendar';
import { showToast } from '../components/toast';
import { buildReport } from '../domain/report';
import { addMonths, longDate, monthLabel, monthRange, today } from '../domain/dates';
import { excelReport } from '../services/excelReport';
import { reportHtml } from '../services/report';
import { forgetFolder, MIME, pdfBytes, saveToDevice, shareBytes, sharePdf } from '../services/files';
import { useTheme } from '../theme';
import type { Nav } from '../navigation/types';

export default function ExportReport() {
  const nav = useNavigation<Nav>();
  const t = useTheme();
  const money = useMoney();
  const { txns, categories, accounts, budgets, settings } = useStore();
  const startDay = startDayOf(settings);
  const currency = currencyOf(settings);
  const [mode, setMode] = useState<'month' | 'range'>('month');
  const [month, setMonth] = useState(() => monthRange(today(), startDay).from);
  const [custom, setCustom] = useState(() => monthRange(today(), startDay));
  const [busy, setBusy] = useState('');
  const range = mode === 'month' ? monthRange(month, startDay) : custom;

  // Rebuilt whenever the data or period changes, so exports are always current.
  const result = useMemo(() => {
    try { return { report: buildReport({ txns, categories, accounts, budgets, startDay }, range), error: '' }; }
    catch (e) { return { report: null, error: (e as Error).message }; }
  }, [txns, categories, accounts, budgets, startDay, range.from, range.to]);
  const report = result.report;
  const name = (ext: string) => `ExpenseFlow ${range.from} to ${range.to}.${ext}`;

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
  const share = (kind: 'pdf' | 'xlsx') => run(`share-${kind}`, () =>
    kind === 'pdf' ? sharePdf(name('pdf'), reportHtml(report!, currency)) : shareBytes(name('xlsx'), excelReport(report!, currency), MIME.xlsx));

  return (
    <Screen title="Export report" right={<IconButton icon="arrow-back" label="Back" onPress={() => nav.goBack()} />}>
      <Segmented value={mode} onChange={setMode} options={[{ value: 'month', label: 'Month' }, { value: 'range', label: 'Date range' }]} />
      {mode === 'month' ? (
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
      {!report && <Empty icon="alert-circle-outline" text={result.error} />}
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
          <Button label="Change download folder" kind="secondary" disabled={!!busy} onPress={async () => { await forgetFolder(); showToast('You will choose a folder on the next download'); }} />
        </>
      )}
    </Screen>
  );
}
