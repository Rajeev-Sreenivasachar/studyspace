import type { MusicResult } from '@/lib/model';
import { catalog, catalogArtists, type Album, type Catalog, type Credit, type Track } from './catalog';
import { edition, idPattern, normalize } from './normalize';

type Artist = { id: string; name: string; disambiguation?: string; aliases?: { name: string }[]; country?: string };
type CreditRow = { artist: Artist; name?: string; joinphrase?: string };
type ReleaseGroup = { id: string; title: string; 'primary-type'?: string; 'secondary-types'?: string[] };
type Release = { id: string; title: string; date?: string; status?: string; 'release-group'?: ReleaseGroup; 'artist-credit'?: CreditRow[] };
type Recording = { id: string; title: string; 'artist-credit'?: CreditRow[]; releases?: Release[] };
type MusicBrainzResponse = { artists?: Artist[]; recordings?: Recording[] };
type Cached = { data: MusicBrainzResponse; until: number };
const base = 'https://musicbrainz.org/ws/2/';
const agent = process.env.MUSIC_USER_AGENT || 'Songillion/0.1 (https://github.com/Rajeev-Sreenivasachar/studyspace)';
const cache = new Map<string, Cached>();
const pending = new Map<string, Promise<MusicBrainzResponse>>();
let queue = Promise.resolve();
let nextRequest = 0;

function lucene(text: string) {
  return '"' + text.replace(/["\\]/g, '\\$&') + '"';
}

function remote(path: string, query: string, limit: number) {
  const url = base + path + '?' + new URLSearchParams({ query, limit: String(limit), fmt: 'json' });
  const existing = cache.get(url);
  if (existing && existing.until > Date.now()) return Promise.resolve(existing.data);
  const inFlight = pending.get(url);
  if (inFlight) return inFlight;
  if (pending.size >= 4 || nextRequest - Date.now() > 7000) return Promise.reject(new Error('MusicBrainz is temporarily busy'));

  const request = queue.then(async () => {
    await new Promise(resolve => setTimeout(resolve, Math.max(0, nextRequest - Date.now())));
    nextRequest = Date.now() + 1150;
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': agent, Accept: 'application/json' },
        signal: AbortSignal.timeout(4500), next: { revalidate: 86400 },
      });
      if (response.status === 429 || response.status === 503) {
        const retryAfter = response.headers.get('retry-after') || '';
        const seconds = Number(retryAfter || '5');
        const wait = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(retryAfter) - Date.now();
        nextRequest = Date.now() + Math.max(1150, Math.min(60000, wait || 5000));
      }
      if (!response.ok) throw new Error('MusicBrainz returned ' + response.status);
      const data: MusicBrainzResponse = await response.json();
      if (cache.size >= 180) cache.delete(cache.keys().next().value!);
      cache.set(url, { data, until: Date.now() + 86_400_000 });
      return data;
    } catch (error) {
      if (existing) return existing.data;
      throw error;
    }
  }).finally(() => pending.delete(url));
  pending.set(url, request);
  queue = request.then(() => {}, () => {});
  return request;
}

function credits(rows: CreditRow[] = []): Credit[] {
  return rows.map(credit => [credit.artist.id, credit.name || credit.artist.name, credit.joinphrase || '', credit.artist.name]);
}

export async function findArtists(query: string): Promise<{ artists: MusicResult[]; offline: boolean }> {
  const term = normalize(query);
  if (!term) return { artists: [], offline: false };
  const local = catalogArtists.filter(artist => normalize(artist.title).includes(term));
  try {
    const response = await remote('artist', 'artist:' + lucene(query) + ' OR alias:' + lucene(query), 12);
    const online = (response.artists ?? []).filter(artist => idPattern.test(artist.id)).map(artist => ({
      id: artist.id, title: artist.name, detail: [artist.disambiguation, artist.country].filter(Boolean).join(' · ') || 'MusicBrainz artist',
    }));
    return { artists: [...new Map([...local, ...online].map(artist => [artist.id, artist])).values()].slice(0, 12), offline: false };
  } catch {
    return { artists: local.slice(0, 12), offline: true };
  }
}

export async function catalogForArtist(id: string): Promise<Catalog> {
  if (!idPattern.test(id)) throw new Error('Invalid artist');
  const albums = new Map<string, Album>();
  for (const album of catalog.albums) {
    if (album.credits.some(credit => credit[0] === id) || album.tracks.some(track => track.credits.some(credit => credit[0] === id))) {
      albums.set(album.id, { ...album, tracks: [...album.tracks] });
    }
  }
  try {
    const response = await remote('recording', 'arid:' + id + ' AND status:official', 100);
    const tracks = response.recordings ?? [];
    const eligible = tracks.filter(track => track['artist-credit']?.some(credit => credit.artist.id === id)
      && track.releases?.some(release => release.status === 'Official'));
    for (const row of eligible) {
      const track: Track = { id: row.id, title: edition(row.title), canonical: row.title, credits: credits(row['artist-credit']) };
      for (const release of row.releases ?? []) {
        const group = release['release-group'];
        if (release.status !== 'Official' || !group || !release.date || group['primary-type'] !== 'Album' || group['secondary-types']?.length) continue;
        const found = albums.get(group.id);
        if (found) {
          // Keep edition-specific track lists intact. Live results can verify more tracks on the same edition.
          if (found.releaseId === release.id && !found.tracks.some(item => item.id === track.id)) found.tracks.push(track);
          continue;
        }
        albums.set(group.id, {
          id: group.id, releaseId: release.id, title: group.title || release.title, date: release.date, genre: '', subgenre: '',
          credits: credits(release['artist-credit']), tracks: [track],
        });
      }
    }
    const artistCredit = eligible.flatMap(recording => credits(recording['artist-credit'])).find(credit => credit[0] === id);
    if (artistCredit) {
      albums.set('discography:' + id, {
        id: 'discography:' + id, releaseId: '', title: artistCredit[3] + ' recordings', date: '',
        genre: '', subgenre: '', credits: [artistCredit],
        tracks: eligible.map(row => ({ id: row.id, title: edition(row.title), canonical: row.title, credits: credits(row['artist-credit']) })),
      });
    }
  } catch (error) {
    if (!albums.size) throw error;
  }
  return { albums: [...albums.values()], popularity: catalog.popularity };
}
