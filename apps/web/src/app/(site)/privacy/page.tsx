import type { Metadata } from 'next';
export const metadata: Metadata = {
  title: 'Privacy',
  description: 'What AquaEcho stores about you and your swims, who can see it, and how to download or delete it.',
  alternates: { canonical: '/privacy/' },
};

export default function Privacy() {
  return (
    <article className="wrap stack prose">
      <h1>Privacy</h1>
      <p><strong>This is a working draft. It has not had legal review and will change before launch.</strong></p>
      <h2>What we store</h2>
      <p>Your email address, display name, age group, pool settings and goals. For each swim: when it started, how long it took, and the time, strokes and veering for each length.</p>
      <h2>What stays on your device</h2>
      <p>Raw motion recordings. They are processed on your watch or phone and are not uploaded.</p>
      <h2>Who can see your swims</h2>
      <p>You, and any coach you give a code to. Coaches see your swims, totals and goals. You can remove a coach at any time and their access ends immediately.</p>
      <h2>AI summaries</h2>
      <p>These are off unless you switch them on. When on, we send only calculated facts about one swim, such as a change in pace, to an AI model run by Cloudflare. We do not send your name, account or the date.</p>
      <h2>Advertising</h2>
      <p>We do not sell your data or use it for advertising.</p>
      <h2>Taking or deleting your data</h2>
      <p>You can download everything or delete your account from Settings. Our database and sign-in are run by Google Firebase, and our servers by Cloudflare.</p>
    </article>
  );
}
