import React, { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View, Image } from 'react-native';

type SearchGame = {
  id: number;
  name: string;
    cover?: { image_id?: string } | null;
};

type SearchResult =
  | { state: 'loading' }
  | { state: 'error' }
  | { state: 'ready'; games: SearchGame[] };

type IGDBSearchProps = {
  query: string;
  catalogUrl: string;
  gameStatuses: Partial<Record<string, string>>;
  gameRatings: Partial<Record<string, number>>;
};

export default function IGDBSearch({
  query,
  catalogUrl,
  gameStatuses,
  gameRatings,
}: IGDBSearchProps) {
  const [result, setResult] = useState<SearchResult>({ state: 'loading' });

  useEffect(() => {
    const controller = new AbortController();

    async function loadResults() {
      try {
        // Encode the title so spaces and characters like & stay in the query.
        const response = await fetch(
          `${catalogUrl}/search?q=${encodeURIComponent(query)}`,
          { signal: controller.signal }
        );

        if (!response.ok) {
          throw new Error(`Search failed: ${response.status}`);
        }

        const games: SearchGame[] = await response.json();
        if (!controller.signal.aborted) {
          setResult({ state: 'ready', games });
        }
      } catch {
        if (!controller.signal.aborted) {
          setResult({ state: 'error' });
        }
      }
    }

    // Give the user a moment to finish typing before sending a request.
    const timer = setTimeout(() => void loadResults(), 350);

    return () => {
      // Drop the old search when the query changes or the screen closes.
      clearTimeout(timer);
      controller.abort();
    };
  }, [catalogUrl, query]);

  if (result.state === 'loading') {
    return <Text style={styles.message}>Searching games…</Text>;
  }

  if (result.state === 'error') {
    return (
      <Text style={styles.message}>
        Could not search the catalog. Check that the Go server is running.
      </Text>
    );
  }

  if (result.games.length === 0) {
    return <Text style={styles.message}>No games match your search.</Text>;
  }

  return (
    <View style={styles.results}>
      {result.games.map((game) => {
        // IGDB gives us 740, but GameBox saves activity under igdb-740.
        const gameId = `igdb-${game.id}`;
        const status = gameStatuses[gameId];
        const rating = gameRatings[gameId];

        // Only add the dot when there's both a status and a rating.
        const activity = [
          status,
          rating === undefined ? undefined : `${rating}/5`,
        ]
          .filter(Boolean)
          .join(' · ');

        return (
          <Pressable
            key={gameId}
            accessibilityRole="button"
            onPress={() =>
              router.push({
                pathname: '/games/[id]',
                params: { id: gameId },
              })
            }
            style={styles.card}
          >
            <View style={styles.cover}>
            {game.cover?.image_id && (
                <Image
                source={{
                    uri: `https://images.igdb.com/igdb/image/upload/t_cover_small/${game.cover.image_id}.jpg`,
                }}
                style={styles.cover}
                resizeMode="cover"
                accessible={false}
                />
            )}
            </View>

            <View style={styles.cardText}>
            <Text style={styles.title}>{game.name}</Text>
            {activity !== '' && <Text style={styles.message}>{activity}</Text>}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  results: {
    gap: 12,
  },
  card: {
  backgroundColor: '#1c202b',
  borderRadius: 12,
  padding: 12,
  flexDirection: 'row',
  alignItems: 'center',
  gap: 12,
},
cover: {
  width: 45,
  height: 64,
  borderRadius: 4,
  backgroundColor: '#2a3040',
  overflow: 'hidden',
},
cardText: {
  flex: 1,
  gap: 4,
},
  title: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
  },
  message: {
    color: '#aeb7c8',
    fontSize: 14,
  },
});