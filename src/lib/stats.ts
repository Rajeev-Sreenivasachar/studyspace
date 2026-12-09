import { utcDay, type History } from './model';

export function summarize(history: History[], today = utcDay()) {
  const grades = history.flatMap(game => game.grades);
  const valid = grades.filter(grade => grade.points > 0);
  const days = [...new Set(history.flatMap(game => game.day ? [game.day] : []))].sort();
  const dayStep = 86400000;
  let longest = 0;
  let current = 0;
  let previous = -Infinity;
  for (const day of days) {
    const number = Date.parse(day);
    current = number - previous === dayStep ? current + 1 : 1;
    longest = Math.max(longest, current);
    previous = number;
  }
  if (Date.parse(today) - previous > dayStep) current = 0;
  const topics = new Map<string, { score: number; valid: number; count: number }>();
  const categories = new Map<string, number>();
  for (const grade of grades) {
    const question = grade.question;
    if (!question) continue;
    const topic = topics.get(question.genre) || { score: 0, valid: 0, count: 0 };
    topic.score += grade.points;
    topic.valid += Number(grade.points > 0);
    topic.count++;
    topics.set(question.genre, topic);
    if (grade.points) categories.set(question.category, (categories.get(question.category) || 0) + 1);
  }
  const strongest = [...topics].filter(([name, topic]) => name !== 'mixed' && topic.count >= 3 && topic.valid > 0)
    .sort((a, b) => b[1].score / b[1].count - a[1].score / a[1].count)[0]?.[0];
  const favorite = [...categories].sort((a, b) => b[1] - a[1])[0]?.[0];
  return {
    played: history.length,
    average: history.length ? Math.round(history.reduce((sum, game) => sum + game.total, 0) / history.length) : 0,
    high: Math.max(0, ...history.map(game => game.total)), current, longest,
    accuracy: grades.length ? Math.round(valid.length / grades.length * 100) : 0,
    rarest: valid.sort((a, b) => b.points - a.points)[0],
    strongest, favorite,
  };
}
