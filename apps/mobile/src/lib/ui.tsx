import type { Loadable } from '@aquaecho/client';
import { formatDistance, formatDuration, speakDistance, speakDuration } from '@aquaecho/core';
import type { PeriodStats, Pool, Session, Units } from '@aquaecho/schema';
import { minTarget, palette, space } from '@aquaecho/tokens';
import { Link, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import {
  Alert, Image, Platform, Pressable, ScrollView, Text as RNText, TextInput, View, useColorScheme, type TextInputProps, type TextProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export const fonts = { regular: 'AtkinsonHyperlegibleNext_400Regular', bold: 'AtkinsonHyperlegibleNext_700Bold', black: 'AtkinsonHyperlegibleNext_800ExtraBold' } as const;
export const useColors = () => palette[useColorScheme() === 'dark' ? 'dark' : 'light'];

const SIZES = { body: [19, 28], label: [20, 26], h2: [29, 33], h1: [44, 47], huge: [68, 72] } as const;
/** Text always scales with the reader's system setting, so nothing here fixes a height around it. */
export function Text({ size = 'body', weight, color, style, ...rest }: TextProps & { size?: keyof typeof SIZES; weight?: keyof typeof fonts; color?: string }) {
  const c = useColors();
  const [fontSize, lineHeight] = SIZES[size];
  const family = fonts[weight ?? (size === 'body' ? 'regular' : size === 'label' ? 'bold' : 'black')];
  return <RNText style={[{ color: color ?? c.text, fontFamily: family, fontSize, lineHeight }, style]} {...rest} />;
}
export const Title = ({ children }: { children: ReactNode }) => <Text size="h1" role="heading" aria-level={1}>{children}</Text>;
export const Heading = ({ children }: { children: ReactNode }) => <Text size="h2" role="heading" aria-level={2}>{children}</Text>;

/** The mark takes the text colour, so it works on both themes. */
export function Brand() {
  const { text } = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Image source={require('../../assets/mark.png')} style={{ width: 48, height: 49, tintColor: text }} accessible={false} alt="" />
      <Text size="h2">AquaEcho</Text>
    </View>
  );
}

export function Screen({ children }: { children: ReactNode }) {
  const c = useColors();
  const { top } = useSafeAreaInsets();
  return (
    <ScrollView role="main" style={{ backgroundColor: c.ground }} keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: space.l, paddingTop: top + space.l, paddingBottom: space.xxl, gap: space.xl }}>
      {children}
    </ScrollView>
  );
}
export const Stack = ({ children }: { children: ReactNode }) => <View style={{ gap: space.m }}>{children}</View>;
export const Row = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{children}</View>;

export function Button({ title, label, onPress, quiet, busy }: { title: string; label?: string; onPress: () => void; quiet?: boolean; busy?: boolean }) {
  const c = useColors();
  return (
    <Pressable role="button" aria-label={label ?? title} aria-busy={busy} onPress={onPress}
      style={({ pressed }) => ({
        minHeight: quiet ? minTarget + 4 : 64, paddingHorizontal: space.l, paddingVertical: space.s, alignItems: 'center', justifyContent: 'center',
        borderWidth: 3, borderColor: quiet ? c.text : c.onSignal, backgroundColor: quiet ? c.ground : c.signal, opacity: pressed ? 0.7 : 1,
      })}>
      <Text size="label" weight={quiet ? 'bold' : 'black'} color={quiet ? c.text : c.onSignal}>{title}</Text>
    </Pressable>
  );
}

export const ErrorText = ({ children }: { children: ReactNode }) => <Text role="alert" weight="bold" color={useColors().danger}>{children}</Text>;
export const Notice = ({ children }: { children: ReactNode }) => <Text role="status" aria-live="polite">{children}</Text>;

export function Field({ label, hint, ...input }: { label: string; hint?: string } & TextInputProps) {
  const c = useColors();
  return (
    <View style={{ gap: space.xs }}>
      <Text size="label" aria-hidden>{label}</Text>
      {hint && <Text aria-hidden>{hint}</Text>}
      <TextInput aria-label={hint ? `${label}. ${hint}` : label} {...input}
        style={{ minHeight: 60, borderWidth: 3, borderColor: c.text, color: c.text, backgroundColor: c.ground, paddingHorizontal: space.m, fontFamily: fonts.regular, fontSize: 22 }} />
    </View>
  );
}

export function Choice<T extends string>({ legend, value, options, onChange }: {
  legend: string; value: T | null; options: readonly (readonly [T, string])[]; onChange: (v: T) => void;
}) {
  const c = useColors();
  return (
    <View role="radiogroup" aria-label={legend} style={{ gap: space.s }}>
      <Text size="label" aria-hidden>{legend}</Text>
      <Row>
        {options.map(([v, label]) => {
          const on = v === value;
          return (
            <Pressable key={v} role="radio" aria-checked={on} aria-label={label} onPress={() => onChange(v)}
              style={{ minHeight: minTarget + 4, justifyContent: 'center', paddingHorizontal: space.m, borderWidth: 3, borderColor: c.text, backgroundColor: on ? c.text : c.ground }}>
              <Text weight="bold" color={on ? c.ground : c.text}>{on ? '\u2713 ' : ''}{label}</Text>
            </Pressable>
          );
        })}
      </Row>
    </View>
  );
}

export function Check({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const c = useColors();
  return (
    <Pressable role="checkbox" aria-checked={value} aria-label={label} onPress={() => onChange(!value)}
      style={{ flexDirection: 'row', gap: space.m, minHeight: minTarget, alignItems: 'flex-start' }}>
      <View style={{ width: 34, height: 34, borderWidth: 3, borderColor: c.text, backgroundColor: value ? c.text : c.ground, alignItems: 'center', justifyContent: 'center' }}>
        {value && <Text weight="black" color={c.ground} style={{ lineHeight: 26 }}>{'\u2713'}</Text>}
      </View>
      <Text style={{ flex: 1 }}>{label}</Text>
    </Pressable>
  );
}

const POOLS = { '25m': { length: 25, units: 'metres' }, '50m': { length: 50, units: 'metres' }, '25y': { length: 25, units: 'yards' } } as const;
type PoolKey = keyof typeof POOLS | 'other';
export function PoolPicker({ value, onChange }: { value: Pool; onChange: (p: Pool) => void }) {
  const [key, setKey] = useState<PoolKey>(
    (Object.keys(POOLS) as (keyof typeof POOLS)[]).find((k) => POOLS[k].length === value.length && POOLS[k].units === value.units) ?? 'other');
  const [text, setText] = useState(String(value.length));
  return (
    <>
      <Choice<PoolKey> legend="Pool length" value={key} options={[['25m', '25 metres'], ['50m', '50 metres'], ['25y', '25 yards'], ['other', 'Other']]}
        onChange={(k) => { setKey(k); if (k !== 'other') onChange(POOLS[k]); }} />
      {key === 'other' && (
        <>
          <Field label="Length" keyboardType="decimal-pad" value={text} onChangeText={(t) => { setText(t); onChange({ ...value, length: Number(t.replace(',', '.')) || 0 }); }} />
          <Choice<Units> legend="Measured in" value={value.units} options={[['metres', 'Metres'], ['yards', 'Yards']]} onChange={(units) => onChange({ ...value, units })} />
        </>
      )}
    </>
  );
}

/** One action at a time, with failure reported in words. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true); setError(null);
    try { await fn(); } catch (e) { setError(e instanceof Error && e.message ? e.message : 'Something went wrong. Try again.'); } finally { setBusy(false); }
  };
  return { busy, error, run };
}

export function confirm(title: string, body: string, action: string, onConfirm: () => void) {
  if (Platform.OS === 'web') { if (window.confirm(`${title}\n\n${body}`)) onConfirm(); return; }
  Alert.alert(title, body, [{ text: 'Cancel', style: 'cancel' }, { text: action, style: 'destructive', onPress: onConfirm }]);
}

export function Loaded<T>({ value, children }: { value: Loadable<T>; children: (data: T) => ReactNode }) {
  if (value.state === 'loading') return <Notice>Loading</Notice>;
  if (value.state === 'error') return <ErrorText>This could not be loaded. Check your connection and try again.</ErrorText>;
  return children(value.data);
}

/** Read as one sentence instead of as scattered numbers. */
export function Totals({ stats, units, extra }: { stats: Pick<PeriodStats, 'distanceM' | 'durationS'>; units: Units; extra: [label: string, value: string, spoken?: string][] }) {
  const c = useColors();
  const rest: typeof extra = [['Time', formatDuration(stats.durationS), speakDuration(stats.durationS)], ...extra];
  return (
    <View accessible role="group" aria-label={[speakDistance(stats.distanceM, units), ...rest.map(([l, v, s]) => `${l}: ${s ?? v}`)].join('. ')}
      style={{ backgroundColor: c.signal, padding: space.l, gap: space.m }}>
      <View>
        <Text color={c.onSignal} weight="bold">Distance</Text>
        <Text size="huge" color={c.onSignal} adjustsFontSizeToFit numberOfLines={1}>{formatDistance(stats.distanceM, units)}</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xl, rowGap: space.s }}>
        {rest.map(([l, v]) => <View key={l}><Text color={c.onSignal} weight="bold">{l}</Text><Text size="h2" color={c.onSignal}>{v}</Text></View>)}
      </View>
    </View>
  );
}

export function ListLink({ href, title, detail, spoken }: { href: Href; title: string; detail?: string; spoken?: string }) {
  const c = useColors();
  return (
    <Link href={href} asChild>
      <Pressable role="link" aria-label={spoken ?? title} style={{ borderBottomWidth: 3, borderColor: c.text, paddingVertical: space.m, minHeight: 64, justifyContent: 'center' }}>
        <Text size="label">{title}</Text>
        {detail && <Text>{detail}</Text>}
      </Pressable>
    </Link>
  );
}

export const dayName = (localDate: string) =>
  new Date(`${localDate}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

export const SwimLinks = ({ swims, units, owner }: { swims: Session[]; units: Units; owner?: string }) => (
  <View>
    {swims.map((s) => (
      <ListLink key={s.id} href={{ pathname: '/swim/[id]', params: { id: s.id, ...(owner ? { swimmer: owner } : {}) } }} title={dayName(s.localDate)}
        detail={`${formatDistance(s.distanceM, units)} in ${formatDuration(s.durationS)}`}
        spoken={`${dayName(s.localDate)}. ${speakDistance(s.distanceM, units)} in ${speakDuration(s.durationS)}`} />
    ))}
  </View>
);
