'use client';
import type { Pool, Units } from '@aquaecho/schema';
import { useId, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from 'react';
import type { Loadable } from '@/lib/data';

export const messageOf = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Something went wrong. Try again.');

/** Runs one action at a time and reports failure in words. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true); setError(null);
    try { await fn(); } catch (e) { setError(messageOf(e)); } finally { setBusy(false); }
  };
  return { busy, error, run, setError };
}

export const ErrorText = ({ children }: { children: ReactNode }) => <p role="alert" className="error">{children}</p>;

export function Button({ quiet, busy, children, ...rest }: ComponentProps<'button'> & { quiet?: boolean; busy?: boolean }) {
  return <button type="button" className={quiet ? 'button quiet' : 'button'} aria-disabled={busy || undefined} {...rest}>{children}</button>;
}

export function Field({ label, hint, ...input }: { label: string; hint?: string } & ComponentProps<'input'>) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {hint && <p id={`${id}-hint`} className="quiet-text">{hint}</p>}
      <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
    </div>
  );
}

export function Choice<T extends string>({ legend, name, value, options, onChange }: {
  legend: string; name: string; value: T | null; options: readonly (readonly [T, string])[]; onChange: (v: T) => void;
}) {
  return (
    <fieldset className="choice">
      <legend>{legend}</legend>
      <div>
        {options.map(([v, label]) => (
          <label key={v}>
            <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} required />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Check({ label, ...rest }: { label: ReactNode } & ComponentProps<'input'>) {
  return <label className="check"><input type="checkbox" {...rest} /><span>{label}</span></label>;
}

const POOLS = { '25m': { length: 25, units: 'metres' }, '50m': { length: 50, units: 'metres' }, '25y': { length: 25, units: 'yards' } } as const;
type PoolKey = keyof typeof POOLS | 'other';
const keyOf = (p: Pool): PoolKey =>
  (Object.keys(POOLS) as (keyof typeof POOLS)[]).find((k) => POOLS[k].length === p.length && POOLS[k].units === p.units) ?? 'other';

export function PoolPicker({ value, onChange }: { value: Pool; onChange: (p: Pool) => void }) {
  const [key, setKey] = useState<PoolKey>(keyOf(value));
  return (
    <>
      <Choice legend="Pool length" name="pool" value={key}
        options={[['25m', '25 metres'], ['50m', '50 metres'], ['25y', '25 yards'], ['other', 'Other']]}
        onChange={(k) => { setKey(k); if (k !== 'other') onChange(POOLS[k]); }} />
      {key === 'other' && (
        <>
          <Field label="Length" type="number" inputMode="decimal" min={10} max={100} step="any" required value={value.length || ''}
            onChange={(e) => onChange({ ...value, length: e.target.valueAsNumber || 0 })} />
          <Choice<Units> legend="Measured in" name="pool-units" value={value.units} options={[['metres', 'Metres'], ['yards', 'Yards']]}
            onChange={(units) => onChange({ ...value, units })} />
        </>
      )}
    </>
  );
}

export function Loaded<T>({ value, children }: { value: Loadable<T>; children: (data: T) => ReactNode }) {
  if (value.state === 'loading') return <p role="status">Loading</p>;
  if (value.state === 'error') return <ErrorText>This could not be loaded. Check your connection, then reload the page.</ErrorText>;
  return children(value.data);
}

export function Form({ onSubmit, children }: { onSubmit: () => void; children: ReactNode }) {
  return <form onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit(); }}>{children}</form>;
}

/** Native dialog: traps focus, closes on Escape and returns focus by itself. */
export function Confirm({ trigger, label, title, body, action, onConfirm }: {
  trigger: string; /** Fuller name for screen readers, when several triggers read the same. */ label?: string; title: string; body: string; action: string; onConfirm: () => Promise<unknown>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const { busy, error, run } = useAction();
  return (
    <>
      <Button quiet aria-label={label} onClick={() => ref.current?.showModal()}>{trigger}</Button>
      <dialog ref={ref} aria-labelledby={id}>
        <h2 id={id}>{title}</h2>
        <p>{body}</p>
        {error && <ErrorText>{error}</ErrorText>}
        <div className="row">
          <Button busy={busy} onClick={() => run(async () => { await onConfirm(); ref.current?.close(); })}>{action}</Button>
          <Button quiet onClick={() => ref.current?.close()}>Cancel</Button>
        </div>
      </dialog>
    </>
  );
}
