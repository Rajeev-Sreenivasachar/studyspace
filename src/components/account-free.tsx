'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowRight, Disc3, Flame, Gauge, Trophy } from 'lucide-react';
import { api, clearLocalData, localHistory, mergeHistory, motionKey } from '@/lib/browser';
import { modes, type History } from '@/lib/model';
import { summarize } from '@/lib/stats';

export function MotionPreference() {
  useEffect(() => {
    try { document.documentElement.dataset.reducedMotion = localStorage.getItem(motionKey) || 'off'; }
    catch { /* OS preference still applies. */ }
  }, []);
  return null;
}

export function Stats() {
  const [history, setHistory] = useState<History[]>();
  useEffect(() => {
    const controller = new AbortController();
    void api<{ history: History[] }>('history', undefined, controller.signal)
      .then(result => { if (!controller.signal.aborted) setHistory(mergeHistory(localHistory(), result.history)); })
      .catch(() => { if (!controller.signal.aborted) setHistory(localHistory()); });
    return () => controller.abort();
  }, []);
  const stats = summarize(history ?? []);
  const rows = [
    { label: 'Games played', value: stats.played, icon: Disc3 },
    { label: 'Best score', value: stats.high, icon: Trophy },
    { label: 'Daily streak', value: stats.current, icon: Flame },
    { label: 'Answer accuracy', value: stats.accuracy + '%', icon: Gauge },
  ];
  return <section className="play-page stats-page entrance">
    <div className="play-heading"><p className="eyebrow"><Disc3 size={16} /> Guest profile</p><h1>My stats<span className="dot">.</span></h1><p>Your scores and streaks on this device.</p></div>
    <div className="stat-grid">{rows.map(({ label, value, icon: Icon }) => <div key={label} className="stat"><Icon size={21} /><strong>{value}</strong><span>{label}</span></div>)}</div>
    {!history ? <p className="field-hint" role="status">Loading stats…</p> : !history.length ? <div className="empty-state"><h2>Nothing in rotation yet.</h2><p>Finish a game to start tracking your scores.</p><Link className="button primary" href="/#play">Find a game <ArrowRight size={17} /></Link></div> : <>
      <dl className="stat-detail"><div><dt>Average score</dt><dd>{stats.average}</dd></div><div><dt>Longest daily streak</dt><dd>{stats.longest} {stats.longest === 1 ? 'day' : 'days'}</dd></div>
        <div><dt>Rarest answer</dt><dd>{stats.rarest?.answer ? stats.rarest.answer.title + ' · ' + stats.rarest.points + ' pts' : '—'}</dd></div>
        <div><dt>Strongest genre</dt><dd>{stats.strongest ?? '—'}</dd></div><div><dt>Most correct answers</dt><dd>{stats.favorite ?? '—'}</dd></div></dl>
      <div className="results-list"><h2>Recent games</h2>{history.map((game, index) => <details className="history-row" key={game.id}>
        <summary className="result-row"><span className="track-number">{String(index + 1).padStart(2, '0')}</span><div><strong>{modes.find(mode => mode.id === game.mode)?.name}</strong><span>{game.day || new Date(game.date).toLocaleDateString()}</span></div><b>{game.total}</b></summary>
        <ol className="history-detail">{game.grades.map((grade, index) => <li key={index}><span>{grade.answer?.title ?? grade.label}</span><b>{grade.points}</b></li>)}</ol>
      </details>)}</div>
    </>}
  </section>;
}

export function Settings() {
  const [reduced, setReduced] = useState<boolean>();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try { setReduced(localStorage.getItem(motionKey) === 'on'); }
      catch { setReduced(false); }
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  function toggle() {
    const next = !reduced;
    setReduced(next);
    document.documentElement.dataset.reducedMotion = next ? 'on' : 'off';
    try { localStorage.setItem(motionKey, next ? 'on' : 'off'); } catch { /* Preference only applies while open. */ }
  }
  async function remove() {
    setBusy(true);
    setStatus('');
    try {
      await api('delete', { confirm: true });
      try { clearLocalData(); } catch { /* Local storage was disabled. */ }
      document.documentElement.dataset.reducedMotion = 'off';
      setReduced(false);
      setStatus('Game data deleted.');
      setConfirm(false);
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Could not delete game data.'); }
    finally { setBusy(false); }
  }
  return <div className="settings-list">
    <div className="settings-row"><div><h2>Reduce motion</h2><p>Dial down score animations and transitions.</p></div><button className="chip" type="button" aria-pressed={Boolean(reduced)} onClick={toggle}>{reduced ? 'On' : 'Off'}</button></div>
    <div className="settings-row"><div><h2>Delete game data</h2><p>Clear your history, streaks, and saved game sessions from this browser and its guest session.</p></div><button className="button quiet" type="button" onClick={() => setConfirm(!confirm)}>{confirm ? 'Cancel' : 'Delete data'}</button></div>
    {confirm && <div className="settings-confirm"><p>This permanently deletes your saved scores and streaks.</p><button className="button danger" type="button" disabled={busy} onClick={() => void remove()}>{busy ? 'Deleting…' : 'Confirm deletion'}</button></div>}
    {status && <p role="status" className="field-hint">{status}</p>}
  </div>;
}

export function Feedback() {
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setStatus('');
    try {
      const params = new URLSearchParams(window.location.search);
      const game = params.get('game');
      const round = params.get('round');
      const result = await api<{ deviceOnly?: boolean }>('report', { message, ...(game && round !== null ? { game, round } : {}) });
      setMessage('');
      setStatus(result.deviceOnly ? 'Note saved on this device.' : 'Feedback saved. Thanks for sending it.');
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Could not save feedback.'); }
    finally { setBusy(false); }
  }
  return <form className="feedback-form" onSubmit={submit}><label className="field-label" htmlFor="feedback">Your feedback</label>
    <textarea id="feedback" value={message} onChange={event => setMessage(event.target.value)} minLength={5} maxLength={600} required rows={5} />
    <p className="field-hint">Please keep personal information out of your message.</p>
    <button className="button primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Send feedback'} <ArrowRight size={17} /></button>
    {status && <p className="field-hint" role="status">{status}</p>}
  </form>;
}
