import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { Disc3, Headphones, Settings2 } from 'lucide-react';
import { MotionPreference } from '@/components/account-free';
import { browserSaveMode } from '@/lib/hosting';
import '@fontsource-variable/manrope';
import '@fontsource-variable/space-grotesk';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.VERCEL_URL ? 'https://' + process.env.VERCEL_URL : 'http://localhost:3000'),
  title: { default: 'songillion. — how deep is your rotation?', template: '%s · songillion.' },
  description: 'Ten music trivia questions. Twenty seconds each. Dig for the rarest answers in your rotation.',
  applicationName: 'songillion.',
  openGraph: { title: 'songillion. — how deep is your rotation?', description: 'Find the rarest answers in music trivia.', type: 'website' },
  twitter: { card: 'summary_large_image' },
};
export const viewport: Viewport = { themeColor: '#111016' };

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" data-browser-save={browserSaveMode() ? 'true' : undefined}><body>
    <MotionPreference />
    <a className="skip-link" href="#content">Skip to content</a>
    <header className="site-header">
      <div className="shell header-inner">
        <Link className="wordmark" href="/"><span className="mark"><Disc3 aria-hidden="true" /></span>songillion<span className="dot">.</span></Link>
        <nav aria-label="Primary navigation">
          <Link href="/#play">Play</Link>
          <Link href="/how-to-play" className="help-nav">How to play</Link>
          <Link href="/stats">My stats</Link>
          <Link className="settings-link" href="/settings" aria-label="Settings"><Settings2 size={19} /></Link>
        </nav>
      </div>
    </header>
    <main id="content" className="shell">{children}</main>
    <footer className="shell site-footer">
      <div><Headphones size={16} aria-hidden="true" /><span>songillion.</span></div>
      <nav aria-label="Footer navigation"><Link href="/about">About</Link><Link href="/feedback">Feedback</Link><Link href="/privacy">Privacy</Link></nav>
    </footer>
  </body></html>;
}
