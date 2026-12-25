import type { Metadata } from 'next';
import { SeaHead } from '@/deep/sea-head';
export const metadata: Metadata = {
  title: 'Privacy',
  description: 'What AquaEcho stores about you and your swims, who can see it, and how to download or delete it.',
  alternates: { canonical: '/privacy/' },
};

export default function Privacy() {
  return (
    <>
      <SeaHead title="Privacy" />
      <article className="wrap stack prose">
      <p><strong>This is a working draft. It has not had legal review and will change before launch.</strong></p>
      <h2>What we store</h2>
      <p>Your email address, display name, age group, pool settings and goals. For each swim: when it started, how long it took, and the time, strokes and veering for each length. If you pair a watch, we store its type and when it was paired.</p>
      <h2>What stays on your device</h2>
      <p>Raw motion recordings. They are processed on your watch or phone and are not uploaded. Swim reminders are also kept only on your phone.</p>
      <h2>Apple Health and Health Connect</h2>
      <p>If you allow it, AquaEcho saves your swims to Apple Health or Health Connect. An Apple Watch needs this to vibrate during a swim. We never read your health data.</p>
      <h2>Who can see your swims</h2>
      <p>You, and any coach you give a code to. Coaches see your swims, totals and goals. You can remove a coach at any time and their access ends immediately.</p>
      <h2>Children</h2>
      <p>Under 18s cannot have their own account. A parent or guardian can add them, and then sees and manages their data, watches and coaches. AI summaries are never available for under 18s. Removing a child withdraws consent and deletes everything we hold about them, apart from the record described below.</p>
      <h2>AI summaries</h2>
      <p>These are off unless you switch them on. When on, we send only calculated facts about one swim, such as a change in pace, to an AI model run by Cloudflare. We do not send your name, account or the date.</p>
      <h2>Advertising</h2>
      <p>We do not sell your data or use it for advertising.</p>
      <h2>Records we keep</h2>
      <p>We keep a record of when consent was given or withdrawn, when coaches were added or removed, and when accounts were deleted. It holds account IDs and times, with no names or swims. We also keep encrypted backups.</p>
      <h2>Taking or deleting your data</h2>
      <p>You can download everything or delete your account from Settings. If you signed in with Apple, we also ask Apple to end that link. You can check it in your Apple account settings. Our database and sign-in are run by Google Firebase, and our servers by Cloudflare.</p>
    </article>
    </>
  );
}
