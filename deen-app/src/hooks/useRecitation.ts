import { useEffect, useState } from 'react';
import { getPlayer, subscribe, type PlayerState } from '../lib/recitation';

export function useRecitation(): PlayerState {
  const [s, set] = useState(getPlayer);
  useEffect(() => subscribe(set), []);
  return s;
}
