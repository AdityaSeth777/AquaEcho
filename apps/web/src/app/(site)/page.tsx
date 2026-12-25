import type { Metadata } from 'next';
import Link from 'next/link';
import { DeepScene } from '@/deep/deep';
import { Loader } from '@/deep/loader';
import { CueDemo } from '@/ui/cue-demo';

export const metadata: Metadata = { alternates: { canonical: '/' } };

/** Each `data-shot` section is one scene in src/deep/scene.ts, in the same order. */
export default function Home() {
  return (
    <>
    <Loader />
    <div className="dive">
      <DeepScene />
      <section className="surface" data-shot>
        <h1><span>Aqua</span><span>Echo</span></h1>
        <p>Real-time guidance and tracking for visually impaired and competitive swimmers</p>
        <Link className="button" href="/sign-in/#new">Create an account</Link>
      </section>

      <div data-shot>
        <section className="step">
          <div className="words">
            <h2>Follow the line you can’t see</h2>
            <p>Sighted swimmers steer by the black line on the pool floor. AquaEcho is being built to put that line on your wrist.</p>
          </div>
        </section>
        <section className="step">
          <div className="words">
            <h2>Drift, and you feel it</h2>
            <p>It learns your heading at the start of each length. Veer left and you get one long pulse: steer right.</p>
          </div>
        </section>
        <section className="step">
          <div className="words">
            <h2>Then you’re back on it</h2>
            <p>One light tap means you are straight again. It all happens on the watch or phone, so the pool needs no signal.</p>
          </div>
        </section>
      </div>

      <section className="step" id="cues" data-shot>
        <div className="words">
          <h2>Learn three cues</h2>
          <p>Each has its own rhythm, so you can tell them apart mid-stroke without judging how strong it feels.</p>
          <CueDemo />
        </div>
      </section>

      <section className="step" data-shot>
        <div className="words">
          <h2>Every length, there and back</h2>
          <ul className="facts">
            <li><h3>Counts as you turn</h3><p>Turns, strokes and time are tracked for you, and it shows where you left your line.</p></li>
            <li><h3>Shows only what it measured</h3><p>If something was not measured, your history says so. There are no estimated calories or invented scores.</p></li>
            <li><h3>Does not find the wall</h3><p>AquaEcho cannot tell how far you are from the lane rope or the wall. Keep your tapper, coach and lifeguard.</p></li>
          </ul>
        </div>
      </section>

      <section className="surface last" data-shot>
        <h2>Swim with us before launch</h2>
        <p>We are looking for blind and low-vision swimmers, coaches and clubs to test in the pool. The watch and phone apps are not in the app stores yet.</p>
        <a className="button" href="mailto:contact@adityaseth.in?subject=Testing%20AquaEcho">Email us about testing</a>
      </section>
    </div>
    </>
  );
}
