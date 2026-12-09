import { notFound } from 'next/navigation';
import { Game } from '@/components/game';
import { modes, type Mode } from '@/lib/model';

const supported: Mode[] = ['daily', 'unlimited', 'artist', 'genre'];

export async function generateMetadata({ params }: { params: Promise<{ mode: string }> }) {
  const { mode } = await params;
  return { title: modes.find(item => item.id === mode)?.name || 'Play' };
}

export default async function GamePage({ params }: { params: Promise<{ mode: string }> }) {
  const { mode } = await params;
  const item = modes.find(item => item.id === mode && supported.includes(item.id));
  if (!item) notFound();
  return <Game key={item.id} mode={item.id} />;
}
