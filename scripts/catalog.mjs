import { mkdir, writeFile } from 'node:fs/promises';

const seeds = [
  ['hip hop', 'OutKast', 'Aquemini', 1998, 'southern hip hop'],
  ['hip hop', 'A Tribe Called Quest', 'Midnight Marauders', 1993, 'jazz rap'],
  ['hip hop', 'Nas', 'Illmatic', 1994, 'boom bap'],
  ['hip hop', 'Missy Elliott', 'Supa Dupa Fly', 1997, 'virginia hip hop'],
  ['hip hop', 'Madvillain', 'Madvillainy', 2004, 'experimental hip hop'],
  ['hip hop', 'Kanye West', 'Late Registration', 2005, 'jazz rap'],
  ['hip hop', 'Lupe Fiasco', 'The Cool', 2007, 'conscious hip hop'],
  ['hip hop', 'Clipse', 'Hell Hath No Fury', 2006, 'southern hip hop'],
  ['hip hop', 'Kendrick Lamar', 'To Pimp a Butterfly', 2015, 'jazz rap'],
  ['hip hop', 'Kendrick Lamar', 'good kid, m.A.A.d city', 2012, 'conscious hip hop'],
  ['hip hop', 'J. Cole', '2014 Forest Hills Drive', 2014, 'conscious hip hop'],
  ['hip hop', 'Future', 'DS2', 2015, 'trap'],
  ['hip hop', 'Travis Scott', 'Rodeo', 2015, 'trap'],
  ['hip hop', 'Playboi Carti', 'Die Lit', 2018, 'trap'],
  ['hip hop', 'Tyler, the Creator', 'Flower Boy', 2017, 'alternative hip hop'],
  ['hip hop', 'Noname', 'Room 25', 2018, 'jazz rap'],
  ['hip hop', 'Little Simz', 'Sometimes I Might Be Introvert', 2021, 'conscious hip hop'],
  ['hip hop', 'Freddie Gibbs', 'Piñata', 2014, 'gangsta rap'],
  ['hip hop', 'Pop Smoke', 'Shoot for the Stars Aim for the Moon', 2020, 'drill'],
  ['hip hop', 'Lil Uzi Vert', 'Luv Is Rage 2', 2017, 'melodic rap'],
  ['hip hop', 'Saba', 'Care for Me', 2018, 'jazz rap'],
  ['hip hop', 'Denzel Curry', 'Melt My Eyez See Your Future', 2022, 'southern hip hop'],
  ['r&b and soul', 'Erykah Badu', 'Baduizm', 1997, 'neo-soul'],
  ['r&b and soul', "D'Angelo", 'Voodoo', 2000, 'neo-soul'],
  ['r&b and soul', 'Lauryn Hill', 'The Miseducation of Lauryn Hill', 1998, 'neo-soul'],
  ['r&b and soul', 'Aaliyah', 'Aaliyah', 2001, 'contemporary r&b'],
  ['r&b and soul', 'Usher', 'Confessions', 2004, 'contemporary r&b'],
  ['r&b and soul', 'Alicia Keys', 'Songs in A Minor', 2001, 'neo-soul'],
  ['r&b and soul', 'Frank Ocean', 'Blonde', 2016, 'alternative r&b'],
  ['r&b and soul', 'Frank Ocean', 'channel ORANGE', 2012, 'alternative r&b'],
  ['r&b and soul', 'Solange', 'A Seat at the Table', 2016, 'alternative r&b'],
  ['r&b and soul', 'SZA', 'Ctrl', 2017, 'alternative r&b'],
  ['r&b and soul', 'SZA', 'SOS', 2022, 'contemporary r&b'],
  ['r&b and soul', 'Daniel Caesar', 'Freudian', 2017, 'neo-soul'],
  ['r&b and soul', 'Jhené Aiko', 'Trip', 2017, 'alternative r&b'],
  ['r&b and soul', 'Brent Faiyaz', 'Wasteland', 2022, 'alternative r&b'],
  ['r&b and soul', 'Summer Walker', 'Over It', 2019, 'contemporary r&b'],
  ['r&b and soul', 'Cleo Sol', 'Rose in the Dark', 2020, 'neo-soul'],
  ['r&b and soul', 'Victoria Monét', 'Jaguar II', 2023, 'contemporary r&b'],
  ['r&b and soul', 'Beyoncé', 'Lemonade', 2016, 'contemporary r&b'],
  ['pop', 'Michael Jackson', 'Thriller', 1982, 'dance-pop'],
  ['pop', 'Madonna', 'Like a Prayer', 1989, 'dance-pop'],
  ['pop', 'Taylor Swift', '1989', 2014, 'synth-pop'],
  ['pop', 'Ariana Grande', 'thank u, next', 2019, 'pop r&b'],
  ['pop', 'Dua Lipa', 'Future Nostalgia', 2020, 'dance-pop'],
  ['pop', 'Charli xcx', 'BRAT', 2024, 'dance-pop'],
  ['alternative and indie', 'Radiohead', 'OK Computer', 1997, 'alternative rock'],
  ['alternative and indie', 'The Strokes', 'Is This It', 2001, 'garage rock'],
  ['alternative and indie', 'Beach House', 'Bloom', 2012, 'dream pop'],
  ['alternative and indie', 'Mitski', 'Puberty 2', 2016, 'indie rock'],
  ['alternative and indie', 'Japanese Breakfast', 'Jubilee', 2021, 'indie pop'],
  ['rock', 'Fleetwood Mac', 'Rumours', 1977, 'classic rock'],
  ['rock', 'David Bowie', 'Heroes', 1977, 'art rock'],
  ['rock', 'Led Zeppelin', 'Physical Graffiti', 1975, 'hard rock'],
  ['rock', 'Heart', 'Dreamboat Annie', 1975, 'classic rock'],
  ['electronic', 'Daft Punk', 'Discovery', 2001, 'french house'],
  ['electronic', 'Aphex Twin', 'Selected Ambient Works 85–92', 1992, 'ambient techno'],
  ['electronic', 'Burial', 'Untrue', 2007, 'uk garage'],
  ['electronic', 'Kraftwerk', 'Computer World', 1981, 'synth-pop'],
  ['international and other', 'Burna Boy', 'African Giant', 2019, 'afrobeats'],
  ['international and other', 'ROSALÍA', 'MOTOMAMI', 2022, 'experimental pop'],
  ['international and other', 'Bad Bunny', 'Un Verano Sin Ti', 2022, 'reggaeton'],
  ['international and other', 'Fela Kuti', 'Zombie', 1977, 'afrobeat'],
  ['international and other', 'Ryuichi Sakamoto', 'async', 2017, 'ambient'],
];
const root = 'https://musicbrainz.org/ws/2';
const agent = 'Songillion/0.1 (https://github.com/Rajeev-Sreenivasachar/studyspace)';
const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const normalize = text => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const quote = text => '"' + text.replace(/["\\]/g, '\\$&') + '"';

async function metadata(path, params) {
  for (let attempt = 0; attempt < 3; attempt++) {
    await delay(attempt ? 3000 * attempt : 1100);
    try {
      const response = await fetch(root + path + '?' + new URLSearchParams({ ...params, fmt: 'json' }), { headers: { 'User-Agent': agent }, signal: AbortSignal.timeout(10000) });
      if (response.ok) return await response.json();
      if (![429, 502, 503, 504].includes(response.status)) throw new Error('HTTP ' + response.status);
    } catch (error) {
      if (attempt === 2) throw error;
    }
  }
  throw new Error('MusicBrainz temporarily unavailable');
}

const credits = records => records.map(credit => [credit.artist.id, credit.name || credit.artist.name, credit.joinphrase || '', credit.artist.name]);
const albums = [];
for (const [genre, artist, title, year, subgenre] of seeds) {
  try {
    const result = await metadata('/release', { limit: 50, query: 'release:' + quote(title) + ' AND artist:' + quote(artist) + ' AND date:[' + year + '-01-01 TO ' + year + '-12-31] AND status:official' });
    const release = result.releases.filter(row =>
      normalize(row.title) === normalize(title) && row.date?.startsWith(String(year)) &&
      row['artist-credit'].some(credit => normalize(credit.artist.name) === normalize(artist)) &&
      row['release-group']?.['primary-type'] === 'Album' && !row['release-group']?.['secondary-types']?.length
    ).sort((left, right) => right.date.length - left.date.length || left.date.localeCompare(right.date) || left['track-count'] - right['track-count'])[0];
    if (!release) throw new Error('No matching original-year edition');
    const full = await metadata('/release/' + release.id, { inc: 'recordings+artist-credits+release-groups' });
    const tracks = full.media.flatMap(medium => medium.tracks ?? []).filter(track => track.recording && track['artist-credit']?.length).map(track => ({
      id: track.recording.id, title: track.title, canonical: track.recording.title, credits: credits(track['artist-credit'])
    }));
    if (!tracks.length) throw new Error('Missing recording credits');
    albums.push({ id: release['release-group'].id, releaseId: full.id, title: full.title, date: full.date, credits: credits(full['artist-credit']), genre, subgenre, tracks });
    console.log('Saved', full.title, tracks.length);
  } catch (error) {
    console.warn('Skipped', artist, title, error.message);
  }
}
if (albums.length < 35) throw new Error('Too few verified albums to publish a catalog');

const popularity = {};
for (const [kind, ids] of [
  ['recording', albums.flatMap(album => album.tracks.map(track => track.id))],
  ['release-group', albums.map(album => album.id)],
  ['artist', albums.flatMap(album => album.credits.map(credit => credit[0]))],
]) {
  const unique = [...new Set(ids)];
  const key = kind.replace('-', '_') + '_mbid';
  for (let from = 0; from < unique.length; from += 80) {
    await delay(1100);
    try {
      const response = await fetch('https://api.listenbrainz.org/1/popularity/' + kind, {
        method: 'POST', headers: { 'User-Agent': agent, 'Content-Type': 'application/json' },
        body: JSON.stringify({ [key + 's']: unique.slice(from, from + 80) }), signal: AbortSignal.timeout(9000)
      });
      if (!response.ok) { console.warn('ListenBrainz', response.status); if (response.status === 429) break; continue; }
      for (const row of await response.json()) if (row.total_user_count > 0) popularity[row[key]] = row.total_user_count;
      if (response.headers.get('x-ratelimit-remaining') === '0') {
        await delay(Math.min(60000, 1000 * Number(response.headers.get('x-ratelimit-reset-in') || 1)));
      }
    } catch (error) { console.warn('ListenBrainz', error.message); }
  }
}
await mkdir('src/data', { recursive: true });
await writeFile('src/data/catalog.json', JSON.stringify({ albums, popularity }, null, 2) + '\n');
console.log(albums.length, 'albums;', Object.keys(popularity).length, 'popularity observations');
