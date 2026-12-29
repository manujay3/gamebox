import { useEffect, useState } from 'react';
import type { Game } from './games';

type LoadedGames = {
  idsKey: string;
  games: Game[];
  failed: boolean;
};

export function useSavedIGDBGames(idsKey: string, catalogUrl: string) {
  const [loaded, setLoaded] = useState<LoadedGames | null>(null);

  useEffect(() => {
    if (idsKey === '') return;

    const controller = new AbortController();

    async function loadGames() {
      const games: Game[] = [];
      let failed = false;

      // Fetch by saved ID so a game doesn't have to appear in search first.
      for (const id of idsKey.split(',')) {
        try {
          const response = await fetch(`${catalogUrl}/igdb/${id}`, {
            signal: controller.signal,
          });

          if (!response.ok) {
            throw new Error(`Game request failed: ${response.status}`);
          }

          const game: Game = await response.json();
          games.push(game);
        } catch {
          if (controller.signal.aborted) return;
          failed = true;
        }
      }

      // If one lookup failed, still show the games that loaded.
      if (!controller.signal.aborted) {
        setLoaded({ idsKey, games, failed });
      }
    }

    void loadGames();
    return () => controller.abort();
  }, [idsKey, catalogUrl]);

  // Don't show results from a different filter while this one loads.
  const current = idsKey !== '' && loaded?.idsKey === idsKey ? loaded : null;

  return {
    games: current?.games ?? [],
    loading: idsKey !== '' && current === null,
    failed: current?.failed ?? false,
  };
}