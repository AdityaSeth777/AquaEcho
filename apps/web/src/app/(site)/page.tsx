import type { Metadata } from 'next';
import Link from 'next/link';
import { CueDemo } from '@/ui/cue-demo';

export const metadata: Metadata = { alternates: { canonical: '/' } };

export default function Home() {
  return (
    <>
      <section className="flood hero">
        <div className="wrap">
          <div className="hero-text">
            <h1>Follow the line you can’t see</h1>
            <p>Sighted swimmers steer by the black line on the pool floor. AquaEcho is being built to put that line on your wrist, as vibration.</p>
            <Link className="button" href="/sign-in/#new">Create an account</Link>
          </div>
          <svg className="lane" viewBox="0 0 200 700" preserveAspectRatio="none" aria-hidden="true">
            <path d="M100 0 V120 C100 200 165 215 165 285 S100 370 100 440 V640" />
            <path d="M25 640 H175" />
          </svg>
        </div>
      </section>

      <section className="band invert" id="cues">
        <div className="wrap split">
          <div className="stack">
            <h2>Learn three cues</h2>
            <p>Each one has its own rhythm, so you can tell them apart mid-stroke without judging how strong it feels.</p>
          </div>
          <CueDemo />
        </div>
      </section>

      <section className="band">
        <div className="wrap split">
          <h2>What it does, and what it doesn’t</h2>
          <ul className="facts">
            <li><h3>Tells you when you veer</h3><p>Compares your heading with the start of each length and vibrates when you drift off it. We are still testing how well this works on the wrist.</p></li>
            <li><h3>Counts your lengths</h3><p>Turns, strokes and time are tracked on the watch or phone itself, so it needs no signal at the pool.</p></li>
            <li><h3>Shows only what it measured</h3><p>If something was not measured, your history says so. There are no estimated calories or invented scores.</p></li>
            <li><h3>Does not find the wall</h3><p>AquaEcho cannot tell how far you are from the lane rope or the wall. Keep your tapper, coach and lifeguard.</p></li>
          </ul>
        </div>
      </section>

      <section className="band flood">
        <div className="wrap stack">
          <h2>Swim with us before launch</h2>
          <p>We are looking for blind and low-vision swimmers, coaches and clubs to test AquaEcho in the pool. The watch and phone apps are not in the app stores yet.</p>
          <p><a href="mailto:contact@adityaseth.in?subject=Testing%20AquaEcho">Email us about testing</a></p>
        </div>
      </section>
    </>
  );
}
