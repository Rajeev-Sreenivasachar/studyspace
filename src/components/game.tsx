'use client';

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Clock3, Disc3, Flag, Search, Share2, SkipForward, Timer } from 'lucide-react';
import { activeGame, api, rememberGame } from '@/lib/browser';
import { genres, kinds, modes, tier, type Difficulty, type GameView, type Grade, type Kind, type Mode, type MusicResult } from '@/lib/model';
import { DailyClock } from './daily-clock';

type RoundResult = { game?: GameView; choose?: MusicResult[]; reason?: string };
const initials = Object.keys(genres);
const totalRounds = 10;
const secondsPerRound = 20;

const basisText = {
  listenbrainz: 'Based on ListenBrainz listener counts',
  players: 'Based on Songillion answer frequency',
  combined: 'Based on listener counts and Songillion answer frequency',
  estimate: 'Estimated score · limited listening data',
};

function displayGenre(value: string) {
  return value === 'hip hop' ? 'Hip-hop' : value.replace(/\br&b\b/g, 'R&B').replace(/^./, letter => letter.toUpperCase());
}

function SuggestionList({ items, onPick, current = -1, id }: { items: MusicResult[]; onPick: (result: MusicResult) => void; current?: number; id: string }) {
  if (!items.length) return null;
  return <ul className="suggestions" role="listbox" id={id} aria-label="Matching music">
    {items.map((item, index) => <li key={item.id} role="option" id={id + '-' + index} aria-selected={current === index}>
      <button type="button" onClick={() => onPick(item)}><strong>{item.title}</strong><span>{item.detail}</span></button>
    </li>)}
  </ul>;
}

function useLookup<T>(path: string, enabled: boolean, cooldown = 250) {
  const [answer, setAnswer] = useState<{ key: string; result: T }>();
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void api<T>(path, undefined, controller.signal).then(result => {
        if (!controller.signal.aborted) setAnswer({ key: path, result });
      }).catch(() => {});
    }, cooldown);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [path, enabled, cooldown]);
  return enabled && answer?.key === path ? answer.result : undefined;
}

function Setup({ mode, onStart, busy, error }: {
  mode: Mode; onStart: (options: object) => void; busy: boolean; error: string;
}) {
  const [difficulty, setDifficulty] = useState<Difficulty>('standard');
  const [genreSelection, setGenres] = useState<string[]>([]);
  const [decades, setDecades] = useState<number[]>([]);
  const [kindSelection, setKinds] = useState<Kind[]>([]);
  const [showAdvanced, setAdvanced] = useState(false);
  const [term, setTerm] = useState('');
  const [artist, setArtist] = useState<MusicResult>();
  const [highlight, setHighlight] = useState(-1);
  const options = useLookup<{ genres: string[] }>('options', mode === 'genre' || mode === 'unlimited', 0);
  const remote = useLookup<{ artists: MusicResult[]; offline: boolean }>('artists?q=' + encodeURIComponent(term.trim()), mode === 'artist' && term.trim().length >= 2 && !artist, 425);
  const listId = useId();
  const item = modes.find(item => item.id === mode)!;
  const needArtist = mode === 'artist' && !artist;
  const needGenre = mode === 'genre' && genreSelection.length === 0;
  const initial = mode === 'daily';
  const pick = (choice: MusicResult) => { setArtist(choice); setTerm(choice.title); setHighlight(-1); };
  const toggle = <T,>(value: T, list: T[], update: (next: T[]) => void) => update(list.includes(value) ? list.filter(item => item !== value) : [...list, value]);
  function keys(event: KeyboardEvent<HTMLInputElement>) {
    const choices = remote?.artists ?? [];
    if (event.key === 'ArrowDown' && choices.length) {
      event.preventDefault();
      setHighlight((highlight + 1) % choices.length);
    } else if (event.key === 'ArrowUp' && choices.length) {
      event.preventDefault();
      setHighlight((highlight + choices.length - 1) % choices.length);
    } else if (event.key === 'Enter' && choices[highlight]) {
      event.preventDefault();
      pick(choices[highlight]);
    }
  }

  return <section className="play-page entrance">
    <Link className="back-link" href="/#play"><ArrowLeft size={16} /> All modes</Link>
    <div className="play-heading"><p className="eyebrow"><Disc3 size={16} /> {initial ? 'Daily challenge' : 'Set your rotation'}</p><h1>{item.name}<span className="dot">.</span></h1><p>{item.description.charAt(0).toUpperCase() + item.description.slice(1)}</p></div>
    <form className="setup-panel" onSubmit={event => { event.preventDefault(); onStart({ mode, difficulty, genres: genreSelection, decades, kinds: kindSelection, artist: artist?.id }); }}>
      <div className="game-facts"><span><AudioFact />10 questions</span><span><Timer size={17} />20s per question</span><span>1,000 pts max</span></div>
      {initial && <div className="setup-block daily-detail"><p>Everyone gets the same questions and scoring. Your rotation resets at midnight UTC.</p><DailyClock /></div>}
      {mode === 'artist' && <div className="setup-block">
        <label className="field-label" htmlFor="artist-input">Artist</label>
        <div className="input-shell"><Search size={19} /><input type="search" id="artist-input" role="combobox" autoComplete="off" aria-autocomplete="list" aria-expanded={Boolean(remote?.artists.length)}
          aria-controls={listId} aria-activedescendant={highlight >= 0 && remote?.artists[highlight] ? listId + '-' + highlight : undefined}
          value={term} maxLength={80} placeholder="Search music artists" onKeyDown={keys} onChange={event => { setArtist(undefined); setHighlight(-1); setTerm(event.target.value); }} /></div>
        <SuggestionList id={listId} current={highlight} items={remote?.artists ?? []} onPick={pick} />
        {artist ? <p className="field-hint">Selected {artist.title}.</p> : remote?.offline ? <p className="field-hint">Live search is busy. Showing artists in the starter catalog.</p> : remote && !remote.artists.length ? <p className="field-hint">No matching artists. Try another spelling.</p> : null}
      </div>}
      {(mode === 'genre' || mode === 'unlimited') && <div className="setup-block">
        <label className="field-label" htmlFor="difficulty">Difficulty</label>
        <select id="difficulty" value={difficulty} onChange={event => setDifficulty(event.target.value as Difficulty)}><option value="easy">Easy</option><option value="standard">Standard</option><option value="hard">Deep cuts</option></select>
      </div>}
      {mode === 'genre' && <fieldset className="setup-block"><legend className="field-label">Choose genres</legend><div className="chips">
        {(options?.genres ?? initials).map(genre => <button key={genre} type="button" className="chip" aria-pressed={genreSelection.includes(genre)} onClick={() => toggle(genre, genreSelection, setGenres)}>{displayGenre(genre)}</button>)}
      </div></fieldset>}
      {mode === 'unlimited' && <div className="setup-block">
        <button type="button" className="text-button" onClick={() => setAdvanced(!showAdvanced)} aria-expanded={showAdvanced} aria-controls="unlimited-filters">{showAdvanced ? 'Hide filters' : 'Customize this set'}</button>
        {showAdvanced && <div id="unlimited-filters" className="custom-filters">
          <fieldset><legend className="field-label">Genres</legend><div className="chips">{(options?.genres ?? initials).map(genre => <button type="button" className="chip" key={genre} aria-pressed={genreSelection.includes(genre)} onClick={() => toggle(genre, genreSelection, setGenres)}>{displayGenre(genre)}</button>)}</div></fieldset>
          <fieldset><legend className="field-label">Decades</legend><div className="chips">{[1970, 1980, 1990, 2000, 2010, 2020].map(year => <button type="button" className="chip" key={year} aria-pressed={decades.includes(year)} onClick={() => toggle(year, decades, setDecades)}>{year}s</button>)}</div></fieldset>
          <fieldset><legend className="field-label">Answer types</legend><div className="chips">{kinds.map(kind => <button type="button" className="chip" key={kind} aria-pressed={kindSelection.includes(kind)} onClick={() => toggle(kind, kindSelection, setKinds)}>{displayGenre(kind)}</button>)}</div></fieldset>
        </div>}
      </div>}
      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="button primary" disabled={busy || needArtist || needGenre}>{busy ? 'Building your rotation…' : initial ? 'Load today’s game' : 'Load questions'} {busy ? <Disc3 className="spin" size={19} /> : <ArrowRight size={19} />}</button>
    </form>
  </section>;
}

function AudioFact() { return <Disc3 size={17} aria-hidden="true" />; }

function Reveal({ grade }: { grade: Grade }) {
  const color = grade.points ? tier(grade.points).color : '#94919f';
  return <div className="reveal" style={{ '--score-color': color } as React.CSSProperties}>
    <div className="score-reveal"><span className="score-number">{grade.points > 0 ? '+' : ''}{grade.points}</span><span className="score-tier">{grade.label}</span></div>
    <div className="meter" role="meter" aria-label="Rarity" aria-valuemin={0} aria-valuemax={100} aria-valuenow={grade.points}>
      <span style={{ width: grade.points + '%' }} />
    </div>
    {grade.answer && <div className="answered-title"><strong>{grade.answer.title}</strong><span>{grade.answer.detail}</span></div>}
    <p>{grade.basis ? basisText[grade.basis] : grade.reason}</p>
  </div>;
}

function RecordResult({ game, onRestart }: { game: GameView; onRestart: () => void }) {
  const [status, setStatus] = useState('');
  const match = modes.find(mode => mode.id === game.mode)!;
  async function share() {
    const text = 'songillion. · ' + match.name + (game.day ? ' · ' + game.day : '') + '\n' +
      game.total + '/' + (game.rounds * 100) + '\n' + game.grades.map(grade => grade.points ? (grade.points >= 61 ? '🟪' : '🟫') : '⬛').join('') + '\n' +
      new URL('/', window.location.href).href;
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); setStatus('Copied to clipboard.'); }
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) setStatus('Sharing is unavailable on this device.');
    }
  }

  return <section className="play-page entrance finished">
    <Link className="back-link" href="/#play"><ArrowLeft size={16} /> All modes</Link>
    <div className="play-heading"><p className="eyebrow"><Disc3 size={16} /> {match.name}{game.day ? ' · ' + game.day : ''}</p><h1>That’s a wrap<span className="dot">.</span></h1></div>
    <div className="result-panel">
      <div className="result-score"><strong>{game.total}</strong><span> / {game.rounds * 100} points</span></div>
      <div className="result-strip" aria-label="Points per round">{game.grades.map((grade, index) => <span key={index} title={'Round ' + (index + 1) + ': ' + grade.points} style={{ background: grade.points ? tier(grade.points).color : undefined }}>{grade.points}</span>)}</div>
      <div className="actions"><button className="button primary" type="button" onClick={() => void share()}><Share2 size={16} /> Share score</button>
        {game.mode !== 'daily' ? <button className="button quiet" type="button" onClick={onRestart}>New game <ArrowRight size={17} /></button> : <Link className="button quiet" href="/play/unlimited">Play Unlimited <ArrowRight size={17} /></Link>}</div>
      {status && <p className="field-hint" role="status">{status}</p>}
    </div>
    <div className="results-list"><h2>Track list</h2>
      {game.grades.map((grade, index) => <div className="result-row" key={index}><span className="track-number">{String(index + 1).padStart(2, '0')}</span><div><strong>{grade.answer?.title ?? grade.label}</strong><span>{grade.answer?.detail ?? grade.question?.prompt}</span>
        {grade.label === 'No points' && <Link className="text-button" href={'/feedback?game=' + game.id + '&round=' + index}>Report answer</Link>}
      </div><b>{grade.points}</b></div>)}
    </div>
    <Link className="text-button" href="/stats">See your stats <ArrowRight size={17} /></Link>
  </section>;
}

export function Game({ mode }: { mode: Mode }) {
  const [game, setGame] = useState<GameView>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [term, setTerm] = useState('');
  const [selected, setSelected] = useState<MusicResult>();
  const [choices, setChoices] = useState<MusicResult[]>([]);
  const [choiceHint, setChoiceHint] = useState('');
  const [highlight, setHighlight] = useState(-1);
  const [seconds, setSeconds] = useState(secondsPerRound);
  const [report, setReport] = useState('');
  const [reportStatus, setReportStatus] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false);
  const clockOffset = useRef(0);
  const timeoutSent = useRef(false);
  const listId = useId();

  function update(next: GameView) {
    clockOffset.current = next.serverNow - Date.now();
    timeoutSent.current = false;
    setGame(next);
    setSeconds(next.deadline ? Math.max(0, Math.ceil((next.deadline - next.serverNow) / 1000)) : secondsPerRound);
    rememberGame(next);
  }

  useEffect(() => {
    const last = activeGame(mode);
    if (!last) return;
    const controller = new AbortController();
    void api<GameView>('state/' + last, undefined, controller.signal).then(data => {
      if (!controller.signal.aborted && !inFlight.current) update(data);
    }).catch(() => {});
    return () => controller.abort();
  }, [mode]);

  const query = term.trim();
  const suggestions = useLookup<{ suggestions: MusicResult[] }>(
    'suggest/' + game?.id + '?round=' + game?.cursor + '&q=' + encodeURIComponent(query),
    Boolean(game?.question && query.length >= 2 && !selected && !choices.length && seconds > 0),
  )?.suggestions ?? [];
  const visible = choices.length ? choices : suggestions;

  async function request<T>(path: string, body: object, apply: (result: T) => void) {
    if (inFlight.current) return;
    inFlight.current = true;
    setError('');
    setBusy(true);
    try { apply(await api<T>(path, body)); }
    catch (error) { setError(error instanceof Error ? error.message : 'Could not connect.'); }
    finally { inFlight.current = false; setBusy(false); }
  }

  useEffect(() => {
    if (!game?.deadline || !game.question) return;
    input.current?.focus();
    const { id, cursor, deadline } = game;
    const timer = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline - (Date.now() + clockOffset.current)) / 1000));
      setSeconds(left);
      if (left > 0 || timeoutSent.current || inFlight.current) return;
      timeoutSent.current = true;
      void request<RoundResult>('answer/' + id, { cursor, timedOut: true }, result => {
        if (result.game) update(result.game);
      }).finally(() => {
        // A retry after a network failure is exposed as a button instead of a tight retry loop.
        timeoutSent.current = true;
      });
    }, 125);
    return () => window.clearInterval(timer);
  }, [game]);

  const pick = (choice: MusicResult) => {
    setTerm(choice.title);
    setSelected(choice);
    setChoices([]);
    setChoiceHint('');
    setHighlight(-1);
    input.current?.focus();
  };

  function keys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' && visible.length) {
      event.preventDefault();
      setHighlight((highlight + 1) % visible.length);
    } else if (event.key === 'ArrowUp' && visible.length) {
      event.preventDefault();
      setHighlight((highlight + visible.length - 1) % visible.length);
    } else if (event.key === 'Enter' && visible[highlight]) {
      event.preventDefault();
      pick(visible[highlight]);
    } else if (event.key === 'Escape') { setHighlight(-1); setChoices([]); }
  }

  function submit(pass = false, timedOut = false) {
    if (!game) return;
    void request<RoundResult>('answer/' + game.id, { cursor: game.cursor, ...(selected ? { id: selected.id } : { text: query }), pass, timedOut }, result => {
      if (result.choose?.length) {
        setChoices(result.choose);
        setChoiceHint(result.reason ?? '');
        setHighlight(-1);
      } else if (result.game) {
        update(result.game);
        setChoices([]); setChoiceHint(''); setTerm(''); setSelected(undefined); setHighlight(-1);
      }
    });
  }

  function next() {
    if (!game) return;
    setReport('');
    setReportStatus('');
    setReportOpen(false);
    void request<GameView>('round/' + game.id, { cursor: game.cursor }, update);
  }

  function reportAnswer(event: FormEvent) {
    event.preventDefault();
    if (!game) return;
    void request<{ deviceOnly?: boolean }>('report', { game: game.id, round: game.cursor - 1, message: report }, result => {
      setReport('');
      setReportOpen(false);
      setReportStatus(result.deviceOnly ? 'Note saved on this device.' : 'Report saved.');
    });
  }

  if (!game) return <Setup mode={mode} busy={busy} error={error} onStart={options => void request<GameView>('start', options, update)} />;
  if (game.finished) return <RecordResult game={game} onRestart={() => { setGame(undefined); setError(''); }} />;

  const lastGrade = !game.question && game.grades.at(-1);
  const activeRound = lastGrade ? game.cursor : game.cursor + 1;
  const facts = game.question || lastGrade && lastGrade.question;

  return <section className="play-page entrance">
    <div className="live-nav"><Link className="back-link" href="/#play"><ArrowLeft size={16} /> All modes</Link><span>{modes.find(item => item.id === mode)?.name}</span></div>
    <div className="play-status"><span className="status-round">Question <b>{String(activeRound).padStart(2, '0')}</b> / {totalRounds}</span><strong>{game.total} <span>pts</span></strong></div>
    <div className="progress" aria-label={game.cursor + ' questions completed'}>{Array.from({ length: totalRounds }, (_, index) => <span key={index} className={index < game.cursor ? 'done' : index + 1 === activeRound ? 'current' : ''} />)}</div>
    {facts ? <div className="round-panel">
      <div className="round-header"><span className="eyebrow">{facts.category} / {facts.genre === 'mixed' ? 'Mixed genres' : displayGenre(facts.genre)}</span>
        {game.question && <span className={'round-clock' + (seconds <= 5 ? ' low' : '')} aria-label={seconds + ' seconds remaining'}><Clock3 size={19} />{String(seconds).padStart(2, '0')}s</span>}</div>
      <h1 className="question">{facts.prompt}</h1>
      {facts.context && <p className="question-context">{facts.context}</p>}
      {game.question ? <form className="answer-form" onSubmit={event => { event.preventDefault(); submit(false, seconds === 0); }}>
        <label className="field-label" htmlFor="answer-input">Your answer</label>
        <div className="input-shell"><Search size={19} /><input id="answer-input" ref={input} type="text" role="combobox" autoComplete="off" spellCheck={false} aria-controls={listId}
          aria-autocomplete="list" aria-expanded={Boolean(visible.length)} aria-activedescendant={visible[highlight] ? listId + '-' + highlight : undefined}
          placeholder={'Type ' + (facts.category === 'artists' ? 'an artist' : 'a title')} value={term} maxLength={100} readOnly={seconds === 0}
          onKeyDown={keys} onChange={event => { setTerm(event.target.value); setSelected(undefined); setChoices([]); setHighlight(-1); setChoiceHint(''); }} /></div>
        {choiceHint && <p className="field-hint" role="status">{choiceHint}</p>}
        <SuggestionList id={listId} items={seconds ? visible : []} current={highlight} onPick={pick} />
        {selected && <p className="field-hint">{selected.detail}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions answer-actions"><button className="button primary" type="submit" disabled={busy || (!query && seconds > 0)}>{busy ? 'Checking…' : seconds === 0 ? 'Continue' : 'Lock answer'} <ArrowRight size={18} /></button>
          <button className="button quiet" type="button" disabled={busy || seconds === 0} onClick={() => submit(true)}><SkipForward size={17} /> Pass</button></div>
      </form> : lastGrade && <div aria-live="polite"><Reveal grade={lastGrade} />
        <div className="actions answer-actions"><button className="button primary" type="button" disabled={busy} onClick={next}>Next question <ArrowRight size={18} /></button>
          {!lastGrade.points && lastGrade.label === 'No points' && <button className="button quiet" onClick={() => setReportOpen(!reportOpen)} type="button"><Flag size={15} /> Report answer</button>}</div>
        {reportOpen && <form className="report-form" onSubmit={reportAnswer}><label className="field-label" htmlFor="report">What answer should count?</label><textarea id="report" minLength={5} maxLength={600} value={report} onChange={event => setReport(event.target.value)} required /><button className="button quiet" type="submit" disabled={busy}>Send report</button></form>}
        {reportStatus && <p className="field-hint" role="status">{reportStatus}</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </div>}
    </div> : <div className="round-panel ready">
      <Timer size={32} /><h1 className="question">Ready to drop the needle?</h1><p>Once you open a question, you have 20 seconds to answer.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button primary" disabled={busy} type="button" onClick={next}>{busy ? 'Opening…' : 'Start question 1'} <ArrowRight size={18} /></button>
    </div>}
    <p className="catalog-note">Scores use the verified answer pool for this rotation.</p>
  </section>;
}
