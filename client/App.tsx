import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

const WANT_TO_PLAY_KEY = 'gamebox:want-to-play';

const games = [
  { id: 'hades', title: 'Hades', year: 2020 },
  { id: 'celeste', title: 'Celeste', year: 2018 },
  { id: 'portal-2', title: 'Portal 2', year: 2011 },
];

export default function App() {
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const [wantToPlayIds, setWantToPlayIds] = useState<string[]>([]);

  const selectedGame = games.find((game) => game.id === selectedGameId);
  const isWanted = selectedGame ? wantToPlayIds.includes(selectedGame.id): false;
  const [showWantedOnly, setShowWantedOnly] = useState(false);
  const visibleGames = showWantedOnly ? games.filter((game) => wantToPlayIds.includes(game.id)): games;

  const [storageReady, setStorageReady] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);

  useEffect(() => {
    async function loadWantToPlay() {
      try {
        const saved = await AsyncStorage.getItem(WANT_TO_PLAY_KEY);

        if (saved !== null) {
          setWantToPlayIds(JSON.parse(saved));
        }

        setStorageReady(true);
      } catch {
        setStorageError('Could not load Want to Play. Try reopening GameBox.');
      }
    }

    void loadWantToPlay();
  }, []);

  async function toggleWantToPlay(gameId: string) {
  const nextIds = wantToPlayIds.includes(gameId)
    ? wantToPlayIds.filter((id) => id !== gameId)
    : [...wantToPlayIds, gameId];

  setIsSaving(true);
  setStorageError(null);

  try {
    await AsyncStorage.setItem(WANT_TO_PLAY_KEY, JSON.stringify(nextIds));
    setWantToPlayIds(nextIds);
  } catch {
    setStorageError('Could not save Want to Play. Try again.');
  } finally {
    setIsSaving(false);
  }
}

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {storageError && <Text style={styles.year}>{storageError}</Text>}
      {selectedGame ? (
        <View style={styles.card}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setSelectedGameId(null)}
          >
            <Text style={styles.year}>← Back to Discover</Text>
          </Pressable>

          <Text accessibilityRole="header" style={styles.heading}>
            {selectedGame.title}
          </Text>
          <Text style={styles.year}>Released in {selectedGame.year}</Text>

          <Pressable
            accessibilityRole="button"
            onPress={() => toggleWantToPlay(selectedGame.id)}
            style={styles.wantToPlayButton}
            disabled={!storageReady || isSaving}
          >
            <Text style={styles.wantToPlayLabel}>
              {isWanted ? 'Remove from Want to Play' : 'Add to Want to Play'}
            </Text>
          </Pressable>
        </View>
      ) : (
        <>
          <Text accessibilityRole="header" style={styles.heading}>
            Discover
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: showWantedOnly }}
            onPress={() => setShowWantedOnly((current) => !current)}
            style={styles.card}
          >
            <Text style={styles.title}>
              {showWantedOnly ? 'Show all games' : `Want to Play (${wantToPlayIds.length})`}
            </Text>
          </Pressable>

          {showWantedOnly && visibleGames.length === 0 && (
            <Text style={styles.year}>No games in Want to Play yet.</Text>
          )}
          {visibleGames.map((game) => (
            <Pressable
              key={game.id}
              accessibilityRole="button"
              onPress={() => setSelectedGameId(game.id)}
              style={styles.card}
            >
              <Text style={styles.title}>{game.title}</Text>
              <Text style={styles.year}>{game.year}</Text>
            </Pressable>
          ))}
        </>
      )}

      <StatusBar style="light" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#101218',
  },
  content: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 64,
    paddingBottom: 24,
    gap: 12,
  },
  heading: {
    color: '#ffffff',
    fontSize: 32,
    fontWeight: '700',
  },
  card: {
    backgroundColor: '#1c202b',
    borderRadius: 12,
    padding: 16,
    gap: 4,
  },
  title: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
  },
  year: {
    color: '#aeb7c8',
    fontSize: 14,
  },
  wantToPlayButton: {
    alignSelf: 'flex-start',
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: '#b4f06a',
  },
  wantToPlayLabel: {
    color: '#101218',
    fontWeight: '600',
  },
});