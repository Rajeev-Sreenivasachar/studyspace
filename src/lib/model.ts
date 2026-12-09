export const genres = {
  'hip hop': 35, 'r&b and soul': 30, pop: 10, 'alternative and indie': 10,
  rock: 5, electronic: 5, 'international and other': 5,
};
export const modes = [
  { id: 'daily', name: 'Daily Rotation', description: 'seven questions. one shot a day.' },
  { id: 'unlimited', name: 'Unlimited', description: 'a fresh set whenever you want it.' },
  { id: 'artist', name: 'Artist Specialist', description: 'go deep on one artist’s catalog.' },
  { id: 'genre', name: 'Genre Battle', description: 'play the genres in your rotation.' },
] as const;
export const kinds = ['songs', 'albums', 'artists'] as const;
export type Mode = typeof modes[number]['id'];
export type Kind = typeof kinds[number];
export type Difficulty = 'easy' | 'standard' | 'hard';
export type Selection = {
  mode: Mode;
  rounds: number;
  difficulty: Difficulty;
  genres: string[];
  decades: number[];
  kinds: Kind[];
  artists: string[];
};
export type MusicResult = { id: string; title: string; detail: string; aliases?: string[] };
export type Question = {
  id: string;
  prompt: string;
  category: Kind;
  genre: string;
  context: string;
};
export type Grade = {
  points: number;
  label: string;
  reason: string;
  basis?: 'listenbrainz' | 'players' | 'combined' | 'estimate';
  answer?: MusicResult;
  question?: Question;
};
export type GameView = {
  id: string;
  mode: Mode;
  day?: string;
  question?: Question;
  grades: Grade[];
  total: number;
  rounds: number;
  finished: boolean;
  cursor: number;
  saved: boolean;
  deadline?: number;
  serverNow: number;
};
export type History = {
  id: string; mode: Mode; total: number; rounds: number; date: string; day?: string;
  grades: Grade[]; questions: Question[];
};
export const tiers = [
  { end: 20, name: 'Mainstream', color: '#afb3cd' },
  { end: 40, name: 'Familiar', color: '#a9a4ed' },
  { end: 60, name: 'Underrated', color: '#bf96fa' },
  { end: 80, name: 'Deep Cut', color: '#b58bff' },
  { end: 95, name: 'Underground', color: '#d096fa' },
  { end: 100, name: 'Legendary', color: '#f9d899' },
];
export const tier = (points: number) => tiers.find(item => points <= item.end) ?? tiers[5];
export function utcDay(time = Date.now()) {
  return new Date(time).toISOString().slice(0, 10);
}
