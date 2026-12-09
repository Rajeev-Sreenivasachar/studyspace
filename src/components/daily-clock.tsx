'use client';

import { useEffect, useState } from 'react';

export function DailyClock() {
  const [remaining, setRemaining] = useState('');
  useEffect(() => {
    const update = () => {
      const now = new Date();
      const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
      const minutes = Math.ceil((next - now.getTime()) / 60000);
      const hours = Math.floor(minutes / 60);
      const rest = minutes % 60;
      setRemaining(hours ? hours + 'h ' + rest + 'm' : rest + 'm');
    };
    update();
    const timer = window.setInterval(update, 15000);
    return () => window.clearInterval(timer);
  }, []);
  return <span className="daily-clock">{remaining ? 'Resets in ' + remaining : 'Resets at 00:00 UTC'}</span>;
}
