import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { Feedback, Settings, Stats } from '@/components/account-free';
import { tiers } from '@/lib/model';
import { browserSaveMode } from '@/lib/hosting';

const pages = {
  'how-to-play': 'How to play', about: 'About', feedback: 'Feedback', privacy: 'Privacy', settings: 'Settings', stats: 'My stats',
};
type Page = keyof typeof pages;
type Props = { params: Promise<{ page: string }> };

export function generateStaticParams() {
  return Object.keys(pages).map(page => ({ page }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { page } = await params;
  return { title: pages[page as Page] };
}

export default async function Info({ params }: Props) {
  const { page } = await params;
  if (!Object.hasOwn(pages, page)) notFound();
  if (page === 'stats') return <Stats />;
  return <section className="play-page information entrance">
    <div className="play-heading"><h1>{pages[page as Page]}<span className="dot">.</span></h1></div>
    {page === 'settings' && <Settings />}
    {page === 'feedback' && <><p>{browserSaveMode() ? 'Feedback notes stay on this device during the browser-save release.' : 'Tell us what got in the way, or what you’d like to see in your rotation.'}</p><Feedback /></>}
    {page === 'about' && <>
      <p>Songillion is a music trivia game built around the deep cut. Dig into your rotation for answers other listeners might overlook.</p>
      <h2>Where the music data comes from</h2>
      <p><a href="https://musicbrainz.org/">MusicBrainz</a> provides titles, artist credits, release dates, and track lists. <a href="https://listenbrainz.org/">ListenBrainz</a> provides the listener counts used for measured scoring. Genre labels in the starter catalog are curated.</p>
      <p>Artist Specialist can find artists through live MusicBrainz search. A set needs enough attested answers to fill all ten rounds.</p>
    </>}
    {page === 'privacy' && <>
      <h2>Guest play</h2><p>{browserSaveMode() ? 'This browser stores your game progress, scores, notes, and settings. The game server verifies rounds and returns an encrypted save to this browser.' : 'Songillion uses a signed guest cookie to keep games and daily results linked to this browser. Your browser also stores a copy of your results and your motion preference.'}</p>
      <h2>What is stored</h2><p>{browserSaveMode() ? 'Scores and streaks belong to this browser. Clearing site data removes them. In-progress games can expire after an update.' : 'Game records include the mode, question set, submitted match, score, and completion time. Feedback and answer reports are saved in the game’s database. Short-lived rate-limit records use a keyed identifier instead of storing an address directly in the game tables.'}</p>
      <h2>External services</h2><p>Songillion sends artist search terms to MusicBrainz. The starter catalog includes aggregate public listening counts from ListenBrainz.</p>
      <h2>Delete your data</h2><p>Use <Link href="/settings">Settings</Link> to remove the game records and reports linked to this browser’s guest session.</p>
    </>}
    {page === 'how-to-play' && <>
      <ol className="instructions"><li>Open a rotation. You’ll get ten music questions.</li><li>Each timer starts when you open a question. Lock an answer within 20 seconds or pass.</li><li>For matching titles, pick the artist and release you mean. Typo suggestions need your confirmation.</li><li>Every valid answer is worth 1–100 points. Passes, misses, and timeouts score zero.</li></ol>
      <h2>How rarity works</h2><p>Songillion ranks answers by listener counts within the question’s eligible pool. Incomplete listening data can yield a clearly labeled estimate near the middle of the scale. Daily questions and scores are locked for the day.</p>
      <div className="tier-list">{tiers.map((tier, index) => <div key={tier.name}><span style={{ background: tier.color }} /><strong>{tier.name}</strong><small>{index ? tiers[index - 1].end + 1 : 1}–{tier.end}</small></div>)}</div>
      <Link className="button primary" href="/play/daily">Try the daily <ArrowRight size={18} /></Link>
    </>}
  </section>;
}
