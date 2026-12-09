import Link from 'next/link';
import { ArrowDownRight, ArrowRight, AudioLines, CalendarDays, Disc3, Infinity, Mic2, SlidersHorizontal } from 'lucide-react';
import { DailyClock } from '@/components/daily-clock';

const rotation = [
  { id: 'unlimited', name: 'Unlimited', icon: Infinity, detail: 'A fresh set whenever you want it.' },
  { id: 'artist', name: 'Artist Specialist', icon: Mic2, detail: 'Go deep on one artist’s catalog.' },
  { id: 'genre', name: 'Genre Battle', icon: SlidersHorizontal, detail: 'Pick the sounds you know best.' },
];

export default function Home() {
  return <>
    <section className="hero">
      <div className="hero-copy">
        <p className="eyebrow"><AudioLines size={16} aria-hidden="true" /> Music trivia</p>
        <h1>how deep is<br />your <em>rotation?</em></h1>
        <p className="hero-description">Ten questions. Twenty seconds each. The rarer your answer, the more points it’s worth.</p>
        <div className="actions"><Link className="button primary" href="/play/daily">Play the daily <ArrowRight size={19} /></Link><Link className="button quiet" href="#play">More ways to play <ArrowDownRight size={17} /></Link></div>
      </div>
      <div className="hero-visual" aria-hidden="true">
        <div className="record-jacket"><span className="jacket-logo">s.</span><AudioLines /><span className="jacket-text">THE DAILY ROTATION</span></div>
        <div className="record"><div className="record-label"><span>songillion.</span><span className="spindle" /><span>33⅓ RPM</span></div></div>
        <div className="record-caption"><span>SIDE A</span><span>10 TRACKS / 20 SEC</span></div>
      </div>
    </section>
    <section id="play" className="mode-section" aria-labelledby="mode-title">
      <div className="section-heading"><h2 id="mode-title">Pick your rotation.</h2><span>10 questions / game</span></div>
      <Link className="daily-tile" href="/play/daily">
        <span className="tile-icon"><CalendarDays size={23} aria-hidden="true" /></span>
        <span className="tile-copy"><strong>Daily Rotation</strong><span>One shared set. A new rotation every day.</span></span>
        <DailyClock />
        <ArrowRight className="tile-arrow" size={21} aria-hidden="true" />
      </Link>
      <div className="mode-grid">
        {rotation.map(({ id, name, detail, icon: Icon }) => <Link key={id} className="mode-tile" href={'/play/' + id}>
          <Icon className="mode-icon" size={26} aria-hidden="true" /><ArrowRight className="mode-arrow" size={19} aria-hidden="true" />
          <strong>{name}</strong><span>{detail}</span>
        </Link>)}
      </div>
    </section>
    <section className="home-note"><Disc3 size={34} aria-hidden="true" /><div><h2>Every deep cut counts.</h2><p>Answers come from real music credits, release dates, and track lists.</p></div><Link href="/how-to-play">See how scoring works <ArrowRight size={16} /></Link></section>
  </>;
}
