import assert from 'node:assert/strict';
import { test } from 'node:test';
import { catalogArtists } from '../src/server/catalog';
import { catalogForArtist, findArtists } from '../src/server/musicbrainz';

test('MusicBrainz throttling preserves curated artist lookup and discography', async context => {
  const original = globalThis.fetch;
  context.after(() => { globalThis.fetch = original; });
  let requests = 0;
  globalThis.fetch = async () => {
    requests++;
    return new Response(null, { status: 503, headers: { 'retry-after': '30' } });
  };
  const found = await findArtists('Frank Ocean');
  assert.equal(found.offline, true);
  const artist = catalogArtists.find(artist => artist.title === 'Frank Ocean')!;
  assert.equal(found.artists[0].id, artist.id);
  const fallback = await catalogForArtist(artist.id);
  assert.ok(fallback.albums.some(album => album.title === 'Blonde'));
  assert.equal(requests, 1, 'Retry-After blocks another provider call during its cooldown');
});
