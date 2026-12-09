import { createHash } from 'node:crypto';
import { genres, tier, type Grade, type Kind, type MusicResult, type Question, type Selection } from '@/lib/model';
import { candidates, artistLine, type Album, type Candidate, type Catalog, type Track } from './catalog';
import { distance, edition, normalize } from './normalize';

export type LockedQuestion = Question & { answers: Candidate[]; scores: Record<string, Pick<Grade, 'points' | 'basis'>> };
export type Frequencies = Record<string, number>;
type Draft = { key: string; prompt: string; category: Kind; genre: string; context?: string; answers: Candidate[]; hard?: boolean };

const MINIMUM = 6;
const slotWeights = Object.entries(genres);

function distribute(values: Candidate[], value: (candidate: Candidate) => number | undefined) {
  const observations = values.flatMap(candidate => {
    const measured = value(candidate);
    return measured === undefined || measured <= 0 ? [] : [{ id: candidate.id, measured }];
  }).sort((a, b) => b.measured - a.measured);
  if (observations.length < 4) return new Map<string, number>();
  const percentile = new Map<string, number>();
  for (let start = 0; start < observations.length;) {
    let end = start + 1;
    while (observations[end]?.measured === observations[start].measured) end++;
    const rank = ((start + end - 1) / 2) / (observations.length - 1);
    for (let index = start; index < end; index++) percentile.set(observations[index].id, rank);
    start = end;
  }
  return percentile;
}

export function lockScores(answers: Candidate[], frequencies: Frequencies = {}): LockedQuestion['scores'] {
  const listens = distribute(answers, answer => answer.popularity);
  const familiarity = distribute(answers, answer => answer.familiarity);
  const population = answers.reduce((sum, answer) => sum + (frequencies[answer.id] || 0), 0);
  const players = population >= 30 ? distribute(answers, answer => frequencies[answer.id]) : new Map<string, number>();
  return Object.fromEntries(answers.map(answer => {
    const measured = listens.get(answer.id);
    const familiar = familiarity.get(answer.id);
    const played = players.get(answer.id);
    let score = measured ?? (familiar === undefined ? 0.5 : 0.35 + 0.3 * familiar);
    if (played !== undefined) score = measured === undefined ? 0.15 + 0.7 * played : 0.65 * measured + 0.35 * played;
    const basis = played !== undefined ? measured === undefined ? 'players' : 'combined' : measured === undefined ? 'estimate' : 'listenbrainz';
    return [answer.id, { points: Math.max(1, Math.round(1 + 99 * score)), basis }];
  }));
}

export function publicQuestion({ id, prompt, category, genre, context }: LockedQuestion): Question {
  return { id, prompt, category, genre, context };
}

export function publicAnswer({ id, title, detail }: Candidate): MusicResult {
  return { id, title, detail };
}

function hash(value: string) {
  return createHash('sha256').update(value).digest();
}

function oneWord(track: Track) {
  return /^[\p{L}\p{N}]+(?:['’][\p{L}]+)*$/u.test(edition(track.title));
}

export function buildGame(catalog: Catalog, selection: Selection, seed: string, frequencies: Record<string, Frequencies> = {}) {
  const scoped = catalog.albums.filter(album =>
    (!selection.genres.length || selection.genres.some(genre => genre === album.genre || genre === album.subgenre)) &&
    (!selection.decades.length || selection.decades.includes(Math.floor(Number(album.date.slice(0, 4)) / 10) * 10)) &&
    (!selection.artists.length || album.credits.some(credit => selection.artists.includes(credit[0])) ||
      album.tracks.some(track => track.credits.some(credit => selection.artists.includes(credit[0])))),
  );
  const realAlbums = scoped.filter(album => album.releaseId);
  const ownTracks = (track: Track) => !selection.artists.length || track.credits.some(credit => selection.artists.includes(credit[0]));
  const drafts: Draft[] = [];
  const add = (key: string, prompt: string, category: Kind, genre: string, albums: Album[], predicate?: (track: Track, album: Album) => boolean, hard = false, context?: string) => {
    if (!selection.kinds.includes(category)) return;
    const selected = candidates(category === 'albums' ? albums.filter(album => album.releaseId) : albums, category, catalog.popularity, (track, album) => ownTracks(track) && (!predicate || predicate(track, album)))
      .filter(candidate => category !== 'artists' || !selection.artists.length || selection.artists.includes(candidate.id));
    if (selected.length >= MINIMUM) drafts.push({ key, prompt, category, genre, context, answers: selected, hard });
  };
  const artists = [...new Map(scoped.flatMap(album => [...album.credits, ...album.tracks.flatMap(track => track.credits)])
    .filter(credit => selection.artists.includes(credit[0])).map(credit => [credit[0], credit[3]])).values()];
  const artistContext = artists.length ? 'Credited to ' + artists.join(' or ') : '';
  const decadeLabel = (year: number) => year + 's';
  const context = [artistContext, selection.genres.join(' / '), selection.decades.map(decadeLabel).join(' / ')].filter(Boolean).join(' · ');
  if (selection.artists.length) {
    add('specialist-any', 'Name a song credited to ' + artists.join(' or ') + '.', 'songs', '', scoped);
    add('specialist-albums', 'Name an album by ' + artists.join(' or ') + '.', 'albums', '',
      scoped.filter(album => album.credits.some(credit => selection.artists.includes(credit[0]))), undefined, true);
  }
  for (const album of realAlbums) {
    add('album:' + album.id, 'Name a song from ' + album.title + '.', 'songs', album.genre, [album], undefined, true, artistLine(album.credits));
  }
  const scopes = [...new Set(scoped.flatMap(album => [album.genre, ...(selection.genres.includes(album.subgenre) ? [album.subgenre] : [])]).filter(Boolean))];
  for (const genre of ['', ...scopes]) {
    const pool = genre ? scoped.filter(album => album.genre === genre || album.subgenre === genre) : scoped;
    const style = genre ? genre + ' ' : '';
    const genresLabel = genre ? genre : 'music';
    add(genre + ':artist', 'Name an artist with a ' + style + 'album in the catalog.', 'artists', genre, pool);
    add(genre + ':one', 'Name a ' + style + 'song with a one-word title.', 'songs', genre, pool, oneWord, true);
    add(genre + ':credits', 'Name a ' + style + 'song credited to multiple artists.', 'songs', genre, pool, track => new Set(track.credits.map(credit => credit[0])).size >= 2, true);
    add(genre + ':two-words', 'Name a ' + style + 'song with a two-word title.', 'songs', genre, pool, track => edition(track.title).trim().split(/\s+/u).length === 2);
    add(genre + ':long', 'Name a ' + style + 'song with at least three words in its title.', 'songs', genre, pool, track => edition(track.title).trim().split(/\s+/u).length >= 3, true);
    add(genre + ':am', 'Name a ' + style + 'song with a title starting with A–M.', 'songs', genre, pool, track => /^[a-m]/.test(normalize(track.title)));
    add(genre + ':nz', 'Name a ' + style + 'song with a title starting with N–Z.', 'songs', genre, pool, track => /^[n-z]/.test(normalize(track.title)), true);
    add(genre + ':vowel', 'Name a ' + style + 'song with a title starting with A, E, I, O, or U.', 'songs', genre, pool, track => /^[aeiou]/.test(normalize(track.title)));
    if (selection.artists.length || selection.genres.length) {
      for (const [start, end] of [['a', 'g'], ['h', 'p'], ['q', 'z']]) {
        const starts = new RegExp('^[' + start + '-' + end + ']');
        add(genre + ':initial:' + start, 'Name a ' + style + 'song with a title starting with ' + start.toUpperCase() + '–' + end.toUpperCase() + '.', 'songs', genre, pool, track => starts.test(normalize(track.title)), true);
      }
    }
    add(genre + ':15', 'Name a ' + style + 'album with 15 or more tracks.', 'albums', genre, pool.filter(album => album.tracks.length >= 15), undefined, true);
    add(genre + ':older', 'Name a ' + style + 'song from an album released before 2010.', 'songs', genre, pool.filter(album => album.date && Number(album.date.slice(0, 4)) < 2010));
    const years = [...new Set(pool.map(album => Number(album.date.slice(0, 4))).filter(Boolean))];
    for (const year of years) {
      add(genre + ':year:' + year, 'Name a ' + style + 'song from an album released in ' + year + '.', 'songs', genre, pool.filter(album => album.date.startsWith(String(year))), undefined, Boolean(genre));
    }
    for (const decade of new Set(years.map(year => Math.floor(year / 10) * 10))) {
      const era = pool.filter(album => Number(album.date.slice(0, 4)) >= decade && Number(album.date.slice(0, 4)) < decade + 10);
      add(genre + ':era:' + decade, 'Name a ' + style + 'album released in the ' + decadeLabel(decade) + '.', 'albums', genre, era);
      add(genre + ':eraArtist:' + decade, 'Name an artist with a ' + (genre ? genresLabel + ' ' : '') + 'album from the ' + decadeLabel(decade) + '.', 'artists', genre, era, undefined, true);
    }
  }

  const difficulty = selection.difficulty;
  const order = drafts.sort((left, right) => hash(seed + left.key).compare(hash(seed + right.key)));
  const preferred = order.filter(draft => difficulty === 'standard' || Boolean(draft.hard) === (difficulty === 'hard') || selection.mode === 'artist');
  const eligible = preferred.length >= selection.rounds ? preferred : order;
  if (eligible.length < selection.rounds) return [];
  const picked: Draft[] = [];
  const usedAlbums = new Set<string>();
  for (let index = 0; index < selection.rounds; index++) {
    const random = hash(seed + ':genre:' + index).readUInt32BE() % 100;
    let total = 0;
    const genre = !selection.genres.length && !selection.artists.length
      ? slotWeights.find(([, weight]) => (total += weight) > random)?.[0] : undefined;
    const pool = eligible.filter(draft => !picked.includes(draft));
    const unfeatured = (draft: Draft) => !draft.key.startsWith('album:') || !usedAlbums.has(draft.answers[0].artistIds[0]);
    const selected = pool.find(draft => draft.genre === genre && unfeatured(draft)) ?? pool.find(unfeatured) ?? pool[0];
    picked.push(selected);
    if (selected.key.startsWith('album:')) usedAlbums.add(selected.answers[0].artistIds[0]);
  }
  return picked.map(draft => {
    const id = draft.key;
    return {
      id, prompt: draft.prompt, category: draft.category, genre: draft.genre || 'mixed',
      context: [draft.context, context].filter(Boolean).join(' · '),
      answers: draft.answers, scores: lockScores(draft.answers, frequencies[id]),
    };
  });
}

function terms(candidate: Candidate) {
  return candidate.titleAliases.map(value => normalize(edition(value))).filter(Boolean);
}

export function suggest(pool: Candidate[], query: string, limit = 7) {
  const title = normalize(edition(query));
  if (title.length < 2) return [];
  return pool.flatMap(candidate => {
    const match = Math.min(...terms(candidate).map(term => {
      if (term === title) return 0;
      if (term.startsWith(title)) return 1;
      if (term.includes(title)) return 2;
      if (title.length >= 4 && distance(title, term) <= (title.length > 8 ? 2 : 1)) return 3;
      return Infinity;
    }));
    return match < Infinity ? [{ candidate, match }] : [];
  }).sort((a, b) => a.match - b.match || a.candidate.title.localeCompare(b.candidate.title)).slice(0, limit).map(({ candidate }) => publicAnswer(candidate));
}

export type AnswerInput = { id?: string; text?: string; pass?: boolean };
export type Decision = Grade | { choose: MusicResult[]; reason: string };

export function grade(question: LockedQuestion, input: AnswerInput, alternatives: Candidate[] = []): Decision {
  if (input.pass) return { points: 0, label: 'Passed', reason: 'You skipped this round.' };
  const id = input.id;
  const query = normalize(edition(input.text?.trim() || ''));
  const pool = [...question.answers, ...alternatives.filter(alternative => !question.answers.some(answer => answer.id === alternative.id))];
  const exact = id ? pool.filter(answer => answer.id === id || answer.aliases?.includes(id))
    : query ? pool.filter(answer => terms(answer).includes(query)) : [];
  if (exact.length > 1) return { choose: exact.map(publicAnswer), reason: 'Pick the correct artist and release.' };
  if (!exact.length && !id) {
    const options = suggest(pool, input.text || '');
    if (options.length) return { choose: options, reason: 'Confirm the title you meant.' };
  }
  const candidate = exact[0];
  if (candidate && question.scores[candidate.id]) {
    const score = question.scores[candidate.id];
    return { ...score, label: tier(score.points).name, reason: 'Verified in this question’s answer pool.', answer: publicAnswer(candidate) };
  }
  return {
    points: 0, label: 'No points',
    reason: candidate ? 'That answer does not meet this question’s rules.' : 'We could not verify that answer for this question.',
    ...(candidate ? { answer: publicAnswer(candidate) } : {}),
  };
}
