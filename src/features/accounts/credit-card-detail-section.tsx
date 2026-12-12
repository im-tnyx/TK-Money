import { usePaymentReminderEditor, type ReminderEditorRow } from './use-payment-reminder-editor';
import { useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { layout, radius, spacing, transactionHistoryTokens, typographyTokens, accountFormTokens } from '../../shared/theme/tokens';
import { resolveSurfaceChrome } from '../../shared/theme/surface-material';
import { BottomSheet } from '../../shared/ui/bottom-sheet';
import { Button } from '../../shared/ui/button';
import { Card } from '../../shared/ui/card';
import { MaterialSymbol } from '../../shared/ui/material-symbol';
import type { CreditCardDetailModel, CreditUtilisation } from './credit-card-detail-model';

function DetailIcon({ name, size, color }: { name: 'info' | 'bell'; size: number; color: string }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
    {name === 'info' ? <><Circle cx={12} cy={12} r={9} /><Path d="M12 11v5M12 8h.01" /></> :
      <Path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />}
  </Svg>;
}

export function CreditUtilisationGauge({ utilisation, color }: { utilisation: CreditUtilisation; color: string }) {
  const { colors, financialFontStyle } = useAppTheme();
  const sweep = Math.PI * utilisation.progress;
  const endX = 120 - 96 * Math.cos(sweep), endY = 112 - 96 * Math.sin(sweep);
  return <View accessible accessibilityLabel={'Credit utilisation ' + utilisation.percentage + ', ' + utilisation.status} style={styles.gauge}>
    <Svg width="100%" height="100%" viewBox="0 0 240 128">
      <Path d="M24 112 A96 96 0 0 1 216 112" stroke={colors.surfaceBorder} strokeWidth={10} fill="none" strokeLinecap="round" />
      {utilisation.progress > 0 && <Path d={'M24 112 A96 96 0 0 1 ' + endX + ' ' + endY} stroke={color} strokeWidth={10} fill="none" strokeLinecap="round" />}
    </Svg>
    <View pointerEvents="none" style={styles.gaugeValue}>
      <Text style={[typographyTokens.displayBalance, financialFontStyle('700'), { color }]}>{utilisation.percentage}</Text>
    </View>
  </View>;
}

/** Financial detail remains read-only; reminders have a separate preference/OS boundary. */
export function CreditCardDetailSection({ card, reduceMotion, accountId, interactive = true }: { card: CreditCardDetailModel; reduceMotion: boolean; accountId?: string; interactive?: boolean }) {
  const { colors, fontStyle, financialFontStyle, resolvedSurfaceStyle } = useAppTheme();
  const [sheet, setSheet] = useState<'utilisation' | 'reminders' | null>(null);
  const reminders = usePaymentReminderEditor(accountId, sheet === 'reminders', interactive);
  const caption = [typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }];
  const body = [typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }];
  const amount = [typographyTokens.financialAmount, financialFontStyle('600'), { color: colors.textPrimary }];
  const borderColor = colors[resolveSurfaceChrome(resolvedSurfaceStyle).borderRole];
  const utilisation = card.utilisation;
  const color = utilisation?.status === 'On Track' ? colors.creditUtilisationOnTrack :
    utilisation?.status === 'Utilised' ? colors.creditUtilisationUtilised : colors.destructive;
  const close = () => { if (!reminders.busy) setSheet(null); };
  const outstandingContent = <>
    <Text style={caption}>Outstanding</Text>
    <View style={styles.inline}>
      <Text style={amount}>{card.outstanding ?? '\u2014'}</Text>
      {utilisation && <View style={styles.info}>
        <Text style={[caption, { color }]}>{utilisation.status}</Text>
        <DetailIcon name="info" color={color} size={accountFormTokens.leading.iconSize} />
      </View>}
    </View>
  </>;
  return <>
    <View style={[styles.divider, { backgroundColor: borderColor }]} />
    <View style={styles.utilisationGroup}>
      <View style={styles.limitRow}>
        {utilisation ? <Pressable accessibilityRole="button"
          accessibilityLabel={'Outstanding: ' + (card.outstanding ?? 'Unavailable') + '. Credit utilisation: ' + utilisation.status + ', ' + utilisation.percentage}
          onPress={() => setSheet('utilisation')} style={[styles.flex, styles.limitValue, styles.infoTouch]}>
          {outstandingContent}
        </Pressable> : <View style={[styles.flex, styles.limitValue]}>{outstandingContent}</View>}
        <View style={[styles.end, styles.limitValue]}>
          <Text style={caption}>Total Limit</Text>
          <Text style={amount}>{card.totalLimit ?? '\u2014'}</Text>
        </View>
      </View>
      {utilisation && <View accessible accessibilityRole="progressbar" accessibilityLabel={'Credit utilisation ' + utilisation.percentage}
        accessibilityValue={{ min: 0, max: 100, now: utilisation.progress * 100, text: utilisation.percentage }}
        style={[styles.track, { backgroundColor: colors.surfaceBorder }]}>
        <View style={[styles.fill, { width: `${utilisation.progress * 100}%` as const, backgroundColor: color }]} />
      </View>}
    </View>
    <View style={styles.row}>
      <View style={styles.flex}>
        <Text style={caption}>Amount Due</Text>
        <Text accessibilityLabel="Amount due: statement not available" style={amount}>{'\u2014'}</Text>
      </View>
      <Button label="Pay" size="sm" disabled accessibilityHint="Requires verified billing and repayment support" onPress={() => {}} />
      <Button iconOnly variant="outline" tone="neutral" size="sm" accessibilityLabel="Manage Reminders" disabled={!interactive || !accountId}
        onPress={() => setSheet('reminders')} icon={({ color: iconColor, size }) => <DetailIcon name="bell" color={iconColor} size={size} />} />
    </View>
    <BottomSheet visible={sheet !== null} contentMounted={sheet !== null}
      title={sheet === 'utilisation' ? 'Your Credit Utilisation' : 'Manage Reminders'}
      backdropLabel="Close credit card details" dismissAccessibilityLabel="Close" onDismiss={close} dismissDisabled={reminders.busy} reduceMotion={reduceMotion}
      footer={sheet === 'reminders' ? <Button label="Save" variant="filled" size="md" width="full" disabled={!reminders.canSave} onPress={reminders.save} /> : undefined}>
      {sheet === 'utilisation' && utilisation ? <>
        <CreditUtilisationGauge utilisation={utilisation} color={color} />
        <Text style={[body, { color, textAlign: 'center' }]}>{utilisation.status}</Text>
        <View style={styles.row}>
          <View style={styles.flex}><Text style={caption}>Limit Used</Text><Text style={amount}>{card.outstanding}</Text></View>
          <View style={styles.flex}><Text style={caption}>Available Limit</Text><Text style={amount}>{card.availableLimit}</Text></View>
          <View style={styles.end}><Text style={caption}>Total Limit</Text><Text style={amount}>{card.totalLimit}</Text></View>
        </View>
        <Text style={body}>Credit utilisation is the percentage of your credit limit used, estimated from your recorded outstanding balance.</Text>
        <Text style={body}>High utilisation may affect your credit score. The status is an app indicator, not a credit bureau score or issuer-reported availability.</Text>
      </> : sheet === 'reminders' ? <>
        <ReminderDraft dueDay={card.dueDay} rows={reminders.rows} setRows={reminders.setRows} disabled={reminders.locked} />
        <Text accessibilityLiveRegion="polite" style={caption}>{reminders.message}</Text>
        <View style={styles.choices}>
          <Button label="Reload Preferences" size="xs" variant="outline" disabled={reminders.busy} onPress={reminders.reload} />
          <Button label="Allow Notifications" size="xs" variant="outline" disabled={reminders.locked} onPress={reminders.permission} />
          <Button label="Check Scheduling" size="xs" variant="outline" disabled={reminders.locked} onPress={reminders.reconcile} />
        </View>
        <Text style={caption}>Local reminders use your device time and saved monthly due-day preference, not an issuer statement. Delete all rows and Save to disable. Notification text contains no financial amounts or account names.</Text>
      </> : null}
    </BottomSheet>
  </>;
}

type Reminder = ReminderEditorRow;
const dayChoices = [0, 1, 3, 7, 15] as const;
const timeChoices = [480, 540, 600, 720, 1080, 1260] as const;
function formatTime(minutes: number) {
  const hour = Math.floor(minutes / 60);
  return String(hour % 12 || 12).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0') + (hour < 12 ? ' AM' : ' PM');
}
function formatDays(days: number) { return days === 0 ? 'On the Due Date' : days + (days === 1 ? ' Day Before' : ' Days Before'); }

/** Controlled editor using the existing shared sheet/card geometry. */
function ReminderDraft({ dueDay, rows, setRows, disabled }: { dueDay: number | null; rows: Reminder[];
    setRows: Dispatch<SetStateAction<Reminder[]>>; disabled: boolean }) {
  const { colors, fontStyle } = useAppTheme();
  const nextId = useRef(1000);
  const [editing, setEditing] = useState<{ id: number; field: 'days' | 'minutes' } | null>(null);
  const caption = [typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }];
  const body = [typographyTokens.secondary, fontStyle('400'), { color: colors.textPrimary }];
  function add() {
    if (disabled || dueDay === null) return;
    const id = nextId.current++;
    setRows(old => {
      const candidate = dayChoices.flatMap(days => timeChoices.map(minutes => ({ days, minutes }))).find(x => !old.some(r => r.days === x.days && r.minutes === x.minutes));
      return candidate ? [...old, { id, ...candidate }] : old;
    });
  }
  function choose(value: number) {
    if (disabled || !editing) return;
    const item = rows.find(row => row.id === editing.id);
    if (!item) return;
    const changed = { ...item, [editing.field]: value };
    if (rows.some(row => row.id !== item.id && row.days === changed.days && row.minutes === changed.minutes)) return;
    setRows(old => old.some(row => row.id !== changed.id && row.days === changed.days && row.minutes === changed.minutes)
      ? old : old.map(row => row.id === changed.id ? changed : row)); setEditing(null);
  }
  return <>
    <Card border="outline">
      <View style={[styles.reminderContent, styles.row]}>
        <View style={styles.flex}>
          <Text style={caption}>Due Date</Text>
          <Text style={body}>{dueDay === null ? '\u2014' : dueDay + ' of every month'}</Text>
        </View>
        <Button label="Add Reminder" size="xs" variant="outline" disabled={disabled || dueDay === null || rows.length >= dayChoices.length * timeChoices.length} onPress={add} />
      </View>
    </Card>
    {rows.map(row => <Card key={row.id} border="outline">
      <View style={[styles.reminderContent, styles.row]}>
        <MaterialSymbol name="schedule" color={colors.textSecondary} size={accountFormTokens.leading.iconSize} />
        <View style={[styles.inline, styles.flex]}>
          <Pressable accessibilityRole="button" accessibilityLabel={'Edit days: ' + formatDays(row.days)} disabled={disabled} onPress={() => setEditing({ id: row.id, field: 'days' })}>
            <Text style={[body, styles.editable]}>{formatDays(row.days)}</Text>
          </Pressable>
          <Text style={body}>at</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={'Edit time: ' + formatTime(row.minutes)} disabled={disabled} onPress={() => setEditing({ id: row.id, field: 'minutes' })}>
            <Text style={[body, styles.editable]}>{formatTime(row.minutes)}</Text>
          </Pressable>
        </View>
        <Button iconOnly size="xs" variant="outline" tone="neutral" accessibilityLabel="Delete reminder" disabled={disabled} onPress={() => {
          setRows(old => old.filter(item => item.id !== row.id)); if (editing?.id === row.id) setEditing(null);
        }} icon={({ color, size }) => <MaterialSymbol name="delete" color={color} size={size} />} />
      </View>
    </Card>)}
    {editing && <View style={styles.choices}>
      {(editing.field === 'days' ? dayChoices : timeChoices).map(value => <Button key={value} size="xs" variant="outline" disabled={disabled}
        label={editing.field === 'days' ? formatDays(value) : formatTime(value)} onPress={() => choose(value)} />)}
    </View>}
  </>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: transactionHistoryTokens.accountCard.columnGap },
  inline: { flexDirection: 'row', alignItems: 'center', gap: transactionHistoryTokens.accountCard.columnGap, flexWrap: 'wrap' },
  flex: { flex: 1, minWidth: 0 },
  end: { alignItems: 'flex-end' },
  utilisationGroup: { gap: transactionHistoryTokens.accountCard.columnGap },
  limitRow: { flexDirection: 'row', alignItems: 'flex-end', gap: transactionHistoryTokens.accountCard.columnGap },
  limitValue: { minWidth: 0, flexShrink: 1, gap: transactionHistoryTokens.summary.labelGap },
  infoTouch: { minHeight: accountFormTokens.touchSize, justifyContent: 'flex-end' },
  info: { flexDirection: 'row', gap: transactionHistoryTokens.accountCard.columnGap, alignItems: 'center' },
  divider: { height: StyleSheet.hairlineWidth },
  track: { height: transactionHistoryTokens.accountCard.trackHeight, borderRadius: radius.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.full },
  gauge: { width: '100%', aspectRatio: 240 / 128, justifyContent: 'center' },
  gaugeValue: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  reminderContent: { paddingHorizontal: layout.cardHorizontalPadding, paddingVertical: spacing.sm, minHeight: transactionHistoryTokens.accountCard.reminderMinHeight },
  editable: { textDecorationLine: 'underline' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
