import { NextRequest, NextResponse } from 'next/server';
import { allowedGenres, Problem, readBody, selection } from '@/server/input';
import { idPattern } from '@/server/normalize';
import { findArtists } from '@/server/musicbrainz';
import { answerRound, gameStatus, openRound, roundSuggestions, startGame } from '@/server/play';
import { attach, fingerprint, requireSameOrigin, session } from '@/server/session';
import { history, limit, writeReport, removeHistory } from '@/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Route = { params: Promise<{ action: string[] }> };

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}
function errorResponse(error: unknown) {
  if (error instanceof Problem) return json({ error: error.message }, error.status);
  console.error('Songillion game request failed', error instanceof Error ? error.name : 'StorageError');
  return json({ error: 'The game could not connect. Please try again.' }, 503);
}
function cursor(value: unknown) {
  const result = typeof value === 'string' && /^\d{1,2}$/.test(value) ? Number(value) : value;
  if (typeof result !== 'number' || !Number.isInteger(result) || result < 0 || result >= 10) throw new Problem(400, 'Invalid round.');
  return result;
}
function address(request: NextRequest) {
  return fingerprint(request.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim() || 'local');
}

export async function GET(request: NextRequest, route: Route) {
  try {
    const guest = session(request);
    const [action, id] = (await route.params).action;
    const query = request.nextUrl.searchParams;
    if (action === 'options') return json({ genres: allowedGenres });
    if (action === 'history') return json({ history: guest.fresh ? [] : await history(guest.id) });
    if (action === 'artists') {
      const term = query.get('q')?.trim() || '';
      if (term.length < 2 || term.length > 80) throw new Problem(400, 'Enter 2–80 characters.');
      await limit(address(request) + ':artist', 30);
      return json(await findArtists(term));
    }
    if (id && idPattern.test(id)) {
      if (action === 'state') return attach(json(await gameStatus(guest.id, id)), guest);
      if (action === 'suggest') {
        const term = query.get('q')?.trim() || '';
        if (term.length < 2 || term.length > 100) throw new Problem(400, 'Enter 2–100 characters.');
        return attach(json({ suggestions: await roundSuggestions(guest.id, id, term, cursor(query.get('round'))) }), guest);
      }
    }
    throw new Problem(404, 'That route does not exist.');
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest, route: Route) {
  const receivedAt = Date.now();
  try {
    requireSameOrigin(request);
    const [action, id] = (await route.params).action;
    const guest = session(request);
    const body = await readBody(request);
    if (action === 'start') {
      await limit(address(request) + ':start', 30);
      return attach(json(await startGame(guest.id, selection(body))), guest);
    }
    if (action === 'delete') {
      if (body.confirm !== true) throw new Problem(400, 'Confirm deletion in settings.');
      await removeHistory(guest.id);
      return attach(json({ deleted: true }), guest);
    }
    if (action === 'report') {
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      if (message.length < 5 || message.length > 600) throw new Problem(400, 'Write between 5 and 600 characters.');
      await limit(address(request) + ':report', 5, 3600);
      let context: object = { type: 'feedback' };
      if (typeof body.game === 'string' && idPattern.test(body.game)) {
        const game = await gameStatus(guest.id, body.game);
        const reportRound = cursor(body.round);
        const result = game.grades[reportRound];
        if (!result) throw new Problem(400, 'Submit an answer before reporting this round.');
        context = { type: 'answer', game: game.id, round: reportRound + 1, question: result.question?.prompt, answer: result.answer?.id };
      }
      await writeReport({ player: guest.id, context, message });
      return attach(json({ saved: true }), guest);
    }
    if (id && idPattern.test(id)) {
      if (action === 'round') return attach(json(await openRound(guest.id, id, cursor(body.cursor))), guest);
      if (action === 'answer') {
        const text = typeof body.text === 'string' ? body.text.trim() : '';
        const answerId = typeof body.id === 'string' && idPattern.test(body.id) ? body.id.toLowerCase() : undefined;
        if ((!text && !answerId && body.pass !== true && body.timedOut !== true) || text.length > 100) throw new Problem(400, 'Enter an answer up to 100 characters.');
        return attach(json(await answerRound(guest.id, id, cursor(body.cursor), { id: answerId, text, pass: body.pass === true, timedOut: body.timedOut === true }, receivedAt)), guest);
      }
    }
    throw new Problem(404, 'That route does not exist.');
  } catch (error) {
    return errorResponse(error);
  }
}
