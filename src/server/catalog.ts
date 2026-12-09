import data from '@/data/catalog.json' with { type: 'json' };
import type { Kind, MusicResult } from '@/lib/model';
import { edition, normalize } from './normalize';

export type Credit = [id: string, name: string, join: string, canonical: string];
export type Track = { id: string; title: string; canonical: string; credits: Credit[] };
export type Album = {
  id: string; releaseId: string; title: string; date: string;
  credits: Credit[]; genre: string; subgenre: string; tracks: Track[];
};
export type Candidate = MusicResult & {
  kind: Kind; groups: string[]; popularity?: number; familiarity?: number;
  titleAliases: string[]; artistIds: string[];
};
export type Catalog = { albums: Album[]; popularity: Record<string, number> };
const catalogCredits = (rows: string[][]): Credit[] => rows.map(([id, name, join, canonical]) => [id, name, join, canonical]);
export const catalog: Catalog = {
  popularity: data.popularity,
  albums: data.albums.map(album => ({
    ...album, credits: catalogCredits(album.credits),
    tracks: album.tracks.map(track => ({ ...track, credits: catalogCredits(track.credits) })),
  })),
};
export const subgenres = [...new Set(catalog.albums.map(album => album.subgenre))].sort();
export const catalogArtists = [...new Map(catalog.albums.flatMap(album => album.credits)
  .map(credit => [credit[0], { id: credit[0], title: credit[3], detail: 'MusicBrainz artist' }])).values()];

export function artistLine(credits: Credit[]) {
  return credits.map(([, name, join]) => name + join).join('').trim();
}

function trackCandidate(track: Track, album: Album, popularity: Catalog['popularity']): Candidate {
  const artist = artistLine(track.credits);
  const title = edition(track.title);
  return {
    id: track.id, title, detail: [artist, album.releaseId ? album.title : 'Recording'].filter(Boolean).join(' · '),
    kind: 'songs', groups: [album.id], artistIds: track.credits.map(credit => credit[0]),
    titleAliases: [track.title, track.canonical, title, edition(track.canonical), title + ' ' + artist],
    popularity: popularity[track.id], familiarity: popularity[track.credits[0]?.[0]],
  };
}

export function candidates(albums: Album[], kind: Kind, popularity: Catalog['popularity'], predicate: (track: Track, album: Album) => boolean = () => true) {
  const rows: Candidate[] = albums.flatMap((album): Candidate[] => {
    if (kind === 'songs') return album.tracks.filter(track => predicate(track, album)).map(track => trackCandidate(track, album, popularity));
    if (kind === 'albums') return [{
      id: album.id, title: album.title, detail: artistLine(album.credits) + ' · ' + album.date.slice(0, 4),
      groups: [album.id], artistIds: album.credits.map(credit => credit[0]), kind,
      titleAliases: [album.title, edition(album.title), album.title + ' ' + artistLine(album.credits)],
      popularity: popularity[album.id], familiarity: popularity[album.credits[0]?.[0]],
    }];
    return album.credits.map(([id, credit, , canonical]) => ({
      id, title: canonical, detail: album.genre || 'MusicBrainz artist', groups: [album.id], artistIds: [id],
      kind, titleAliases: [canonical, credit], popularity: popularity[id],
    }));
  });

  const map = new Map<string, Candidate>();
  const byId = new Map<string, Candidate>();
  for (const candidate of rows) {
    const key = candidate.kind === 'artists' ? candidate.id : normalize(candidate.title) + ':' + candidate.artistIds.join(',');
    const existing = byId.get(candidate.id) ?? map.get(key);
    if (existing) {
      existing.titleAliases = [...new Set([...existing.titleAliases, ...candidate.titleAliases])];
      existing.groups = [...new Set([...existing.groups, ...candidate.groups])];
      existing.popularity ??= candidate.popularity;
      if (candidate.id !== existing.id) (existing.aliases ??= []).push(candidate.id);
      byId.set(candidate.id, existing);
      continue;
    }
    byId.set(candidate.id, candidate);
    map.set(key, candidate);
  }
  return [...map.values()].sort((left, right) => left.id.localeCompare(right.id));
}
