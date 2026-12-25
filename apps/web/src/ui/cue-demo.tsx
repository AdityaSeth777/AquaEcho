'use client';
import { CUES, type CueId } from '@aquaecho/core';
import { useRef, useState } from 'react';

const SHOWN: CueId[] = ['veer-left', 'veer-right', 'on-course'];

export function CueDemo() {
  const audio = useRef<AudioContext | null>(null);
  const [last, setLast] = useState<{ id: CueId; n: number } | null>(null);

  const play = (id: CueId) => {
    const cue = CUES[id];
    navigator.vibrate?.(cue.pattern);
    dispatchEvent(new CustomEvent('aquaecho-cue', { detail: { id, pattern: cue.pattern } })); // The 3D watch plays it too.
    const ctx = (audio.current ??= new AudioContext());
    void ctx.resume();
    let t = ctx.currentTime + 0.02;
    cue.pattern.forEach((ms, i) => {
      const end = t + ms / 1000;
      if (i % 2 === 0) {
        const osc = new OscillatorNode(ctx, { frequency: cue.hz });
        const gain = new GainNode(ctx, { gain: 0 });
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.35, t + 0.015);
        gain.gain.setValueAtTime(0.35, end - 0.02);
        gain.gain.linearRampToValueAtTime(0, end);
        osc.connect(gain).connect(new StereoPannerNode(ctx, { pan: cue.pan })).connect(ctx.destination);
        osc.start(t); osc.stop(end);
      }
      t = end;
    });
    setLast((p) => ({ id, n: (p?.n ?? 0) + 1 }));
  };

  return (
    <div className="cues">
      <div className="cue-buttons">
        {SHOWN.map((id) => (
          <button key={id} type="button" onClick={() => play(id)}>
            <span>{CUES[id].label}</span>
            <span className="rhythm" aria-hidden="true" data-playing={last?.id === id || undefined} key={last?.id === id ? last.n : 0}>
              {CUES[id].pattern.map((ms, i) => <i key={i} data-off={i % 2 === 1 || undefined} style={{ width: ms / 5 }} />)}
            </span>
          </button>
        ))}
      </div>
      <p role="status" className="cue-meaning">{last ? CUES[last.id].meaning : 'Choose a cue to hear it. On phones that support it, you will feel it too.'}</p>
    </div>
  );
}
