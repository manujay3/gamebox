import React, { useEffect, useState } from 'react';
import { Link, useLocalSearchParams } from 'expo-router';
import { Platform, StyleSheet, Text, View } from 'react-native';
import App from '../../App';
import { games, type Game } from '../../games';

const CATALOG_URL = 'http://localhost:8080/games';

// A missing game and a server that can't be reached need different messages.
type GameResult =
  | { status: 'loading' }
  | { status: 'found'; game: Game }
  | { status: 'missing' }
  | { status: 'error' };

export default function GameRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();

  if (!id) {
    return <RouteMessage message="Game not found." />;
  }

  // On a phone, localhost refers to the phone itself. Use our sample data for now.
  if (Platform.OS !== 'web') {
    const game = games.find((item) => item.id === id);
    return game ? <App game={game} /> : <RouteMessage message="Game not found." />;
  }

  // Give each game URL a fresh loading state.
  return <WebGameDetails key={id} id={id} />;
}

function WebGameDetails({ id }: { id: string }) {
  const [result, setResult] = useState<GameResult>({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();

    async function loadGame() {
      try {
        // IGDB results use IDs like "igdb-740". Sample games use IDs like "hades".
          const igdbId = /^igdb-(\d+)$/.exec(id)?.[1];
          const url = igdbId
            ? `${CATALOG_URL}/igdb/${igdbId}`
            : `${CATALOG_URL}/${encodeURIComponent(id)}`;

          const response = await fetch(url, {
          signal: controller.signal,
        });

        if (response.status === 404) {
          if (!controller.signal.aborted) {
            setResult({ status: 'missing' });
          }
          return;
        }

        if (!response.ok) {
          throw new Error(`Game request failed: ${response.status}`);
        }

        const game: Game = await response.json();

        if (!controller.signal.aborted) {
          setResult({ status: 'found', game });
        }
      } catch {
        // Leaving the page cancels the request. That's fine.
        if (!controller.signal.aborted) {
          setResult({ status: 'error' });
        }
      }
    }

    void loadGame();

    return () => controller.abort();
  }, [id]);

  switch (result.status) {
    case 'loading':
      return <RouteMessage message="Loading game…" />;
    case 'missing':
      return <RouteMessage message="Game not found." />;
    case 'error':
      return (
        <RouteMessage message="Could not load this game. Check that Go is running, then refresh." />
      );
    case 'found':
      return <App game={result.game} />;
  }
}

function RouteMessage({ message }: { message: string }) {
  return (
    <View style={styles.screen}>
      <Text style={styles.message}>{message}</Text>
      <Link href="/" replace style={styles.link}>
        Back to Discover
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#101218',
    paddingHorizontal: 20,
    paddingTop: 64,
    gap: 12,
  },
  message: { color: '#ffffff', fontSize: 18 },
  link: { color: '#b4f06a' },
});