import type { Metadata } from 'next';
import { SeaHead } from '@/deep/sea-head';
export const metadata: Metadata = {
  title: 'Terms',
  description: 'The terms for using AquaEcho, and what it does and does not do to keep you safe.',
  alternates: { canonical: '/terms/' },
};

export default function Terms() {
  return (
    <>
      <SeaHead title="Terms" />
      <article className="wrap stack prose">
      <p><strong>This is a working draft. It has not had legal review and will change before launch.</strong></p>
      <h2>AquaEcho is an aid, not a safety device</h2>
      <p>It can be wrong, stop working or run out of battery. It does not detect walls, lane ropes or other swimmers. Never swim alone because you have it, and never use it in place of a tapper, lifeguard or coach.</p>
      <h2>Who can use it</h2>
      <p>Accounts are for people aged 18 or over. Where AquaEcho is open to under 18s, a parent or guardian adds them, manages their data and must make sure they are supervised in the water.</p>
      <h2>Your account</h2>
      <p>Keep your sign-in details private. Only give coach codes to people you trust with your swim history.</p>
      <h2>Not medical advice</h2>
      <p>Nothing in AquaEcho is medical advice. Speak to a professional before starting a new training plan.</p>
    </article>
    </>
  );
}
