import React, { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import GameReview from './GameReview';
import { games, type Game } from './games';
import IGDBSearch from './IGDBSearch';
import { useSavedIGDBGames } from './useSavedIGDBGames';

const CATALOG_URL = 'http://localhost:8080/games';

// Keep the original key so older Want to Play saves still load.
const WANT_TO_PLAY_KEY = 'gamebox:want-to-play';
const RATINGS_KEY = 'gamebox:ratings';

const playStatuses = ['Want to Play', 'Playing', 'Played'] as const;
const statusFilters = ['All', ...playStatuses] as const;
const ratingOptions = [1, 2, 3, 4, 5] as const;

type PlayStatus = (typeof playStatuses)[number];
type StatusFilter = (typeof statusFilters)[number];
type Rating = (typeof ratingOptions)[number];

// Both maps use the game ID as the key. A missing key means nothing was set.
type GameStatuses = Partial<Record<string, PlayStatus>>;
type GameRatings = Partial<Record<string, Rating>>;

function parseSavedStatuses(saved: string | null): GameStatuses {
  if (saved === null) return {};

  const data: unknown = JSON.parse(saved);
  const statuses: GameStatuses = {};

  // The first version saved a list of IDs. Every ID meant Want to Play.
  if (Array.isArray(data)) {
    for (const id of data) {
      if (typeof id === 'string') {
        statuses[id] = 'Want to Play';
      }
    }

    return statuses;
  }

  if (data === null || typeof data !== 'object') {
    throw new Error('Invalid saved play statuses');
  }

  // Newer saves have one status per ID. Keep the options the UI supports.
  for (const [id, value] of Object.entries(data)) {
    const status = playStatuses.find((option) => option === value);

    if (status !== undefined) {
      statuses[id] = status;
    }
  }

  return statuses;
}

function parseSavedRatings(saved: string | null): GameRatings {
  if (saved === null) return {};

  const data: unknown = JSON.parse(saved);

  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Invalid saved ratings');
  }

  const ratings: GameRatings = {};

  for (const [id, value] of Object.entries(data)) {
    const rating = ratingOptions.find((option) => option === value);

    if (rating !== undefined) {
      ratings[id] = rating;
    }
  }

  return ratings;
}

export default function App({ game: selectedGame }: { game?: Game } = {}) {
  const [gameStatuses, setGameStatuses] = useState<GameStatuses>({});
  const [gameRatings, setGameRatings] = useState<GameRatings>({});
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [storageReady, setStorageReady] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);

  // On web, null means we're still waiting for Go. An empty array is a valid result.
  // Keep the bundled catalog on phones until they can reach the Go server.
  const [catalog, setCatalog] = useState<Game[] | null>(
    Platform.OS === 'web' ? null : games
  );
  const [catalogError, setCatalogError] = useState(false);

  // A game ID means we're on the details route. Details still use games.ts.
  // Details receives a game from the route. Discover opens without one.
  const gameId = selectedGame?.id;

  useEffect(() => {
    // Only Discover in the browser needs to fetch the list right now.
    if (Platform.OS !== 'web' || gameId !== undefined) return;

    const controller = new AbortController();

    async function loadCatalog() {
      try {
        const response = await fetch(CATALOG_URL, {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`Catalog request failed: ${response.status}`);
        }

        const data: Game[] = await response.json();

        if (!controller.signal.aborted) {
          setCatalog(data);
        }
      } catch {
        // Canceling a request during cleanup isn't an error the user needs to see.
        if (!controller.signal.aborted) {
          setCatalogError(true);
        }
      }
    }

    void loadCatalog();

    return () => {
      controller.abort();
    };
  }, [gameId]);

  // Pick a status first, then search through that list.
  const catalogGames = catalog ?? [];

// Our saved IDs look like "igdb-740". Go's details endpoint takes "740".
const savedIGDBIds =
  Platform.OS === 'web' && !selectedGame && statusFilter !== 'All'
    ? Object.keys(gameStatuses)
        .filter(
          (id) =>
            /^igdb-\d+$/.test(id) && gameStatuses[id] === statusFilter
        )
        .map((id) => id.slice('igdb-'.length))
        .join(',')
    : '';

  const savedIGDB = useSavedIGDBGames(savedIGDBIds, CATALOG_URL);

  const gamesInView =
    statusFilter === 'All'
      ? catalogGames
      : [...catalogGames, ...savedIGDB.games].filter(
          (game) => gameStatuses[game.id] === statusFilter
        );
        
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const igdbQuery = searchQuery.trim();
  const searchIGDB = Platform.OS === 'web' && statusFilter === 'All' && igdbQuery.length > 0;
  const visibleGames = gamesInView.filter((game) =>
    game.title.toLowerCase().includes(normalizedQuery)
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setStorageReady(false);
      setStorageError(null);

      async function loadGameActivity() {
        try {
          // Reload when we come back to a screen so it sees edits made elsewhere.
          const [savedStatuses, savedRatings] = await Promise.all([
            AsyncStorage.getItem(WANT_TO_PLAY_KEY),
            AsyncStorage.getItem(RATINGS_KEY),
          ]);

          if (!active) return;

          const statuses = parseSavedStatuses(savedStatuses);
          const ratings = parseSavedRatings(savedRatings);

          setGameStatuses(statuses);
          setGameRatings(ratings);
          setStorageReady(true);
        } catch {
          if (active) {
            setStorageError('Could not load your saved game activity.');
          }
        }
      }

      void loadGameActivity();

      return () => {
        active = false;
      };
    }, [])
  );

  async function togglePlayStatus(id: string, status: PlayStatus) {
    // Copy the map before changing one entry. Tapping the same status clears it.
    const nextStatuses = { ...gameStatuses };

    if (nextStatuses[id] === status) {
      delete nextStatuses[id];
    } else {
      nextStatuses[id] = status;
    }

    setIsSaving(true);
    setStorageError(null);

    try {
      // Show the new selection after the save goes through.
      await AsyncStorage.setItem(
        WANT_TO_PLAY_KEY,
        JSON.stringify(nextStatuses)
      );
      setGameStatuses(nextStatuses);
    } catch {
      setStorageError('Could not save your play status. Try again.');
    } finally {
      setIsSaving(false);
    }
  }

  async function toggleRating(id: string, rating: Rating) {
    const nextRatings = { ...gameRatings };

    // Same idea as the status buttons: tap again to clear your choice.
    if (nextRatings[id] === rating) {
      delete nextRatings[id];
    } else {
      nextRatings[id] = rating;
    }

    setIsSaving(true);
    setStorageError(null);

    try {
      await AsyncStorage.setItem(RATINGS_KEY, JSON.stringify(nextRatings));
      setGameRatings(nextRatings);
    } catch {
      setStorageError('Could not save your rating. Try again.');
    } finally {
      setIsSaving(false);
    }
  }

  function goBackToDiscover() {
    // A game opened from a direct link may have no previous screen.
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }

  // Wait for saved activity to load before letting the buttons overwrite it.
  const activityButtonsDisabled = !storageReady || isSaving;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {storageError && <Text style={styles.year}>{storageError}</Text>}

      {selectedGame ? (
        <View style={styles.card}>
          <Pressable accessibilityRole="button" onPress={goBackToDiscover}>
            <Text style={styles.year}>← Back to Discover</Text>
          </Pressable>

          <Text accessibilityRole="header" style={styles.heading}>
            {selectedGame.title}
          </Text>
          <Text style={styles.year}>Released in {selectedGame.year}</Text>
          <Text style={styles.year}>{selectedGame.genre}</Text>
          <Text style={styles.description}>{selectedGame.description}</Text>

          <Text style={styles.title}>Play status</Text>

          {playStatuses.map((status) => {
            const isSelected = gameStatuses[selectedGame.id] === status;

            return (
              <Pressable
                key={status}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                disabled={activityButtonsDisabled}
                onPress={() => togglePlayStatus(selectedGame.id, status)}
                style={[
                  styles.statusButton,
                  isSelected && styles.selectedStatusButton,
                ]}
              >
                <Text
                  style={[
                    styles.statusLabel,
                    isSelected && styles.selectedStatusLabel,
                  ]}
                >
                  {isSelected ? `✓ ${status}` : status}
                </Text>
              </Pressable>
            );
          })}

          <Text style={styles.title}>Your rating</Text>

          <View style={styles.buttonRow}>
            {ratingOptions.map((rating) => {
              const isSelected = gameRatings[selectedGame.id] === rating;

              return (
                <Pressable
                  key={rating}
                  accessibilityRole="button"
                  accessibilityLabel={`${rating} out of 5`}
                  accessibilityState={{ selected: isSelected }}
                  disabled={activityButtonsDisabled}
                  onPress={() => toggleRating(selectedGame.id, rating)}
                  style={[
                    styles.statusButton,
                    isSelected && styles.selectedStatusButton,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusLabel,
                      isSelected && styles.selectedStatusLabel,
                    ]}
                  >
                    {rating}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Reset the editor if we switch to another game's details. */}
          <GameReview key={selectedGame.id} gameId={selectedGame.id} />
        </View>
            ) : (
        <>
          <Text accessibilityRole="header" style={styles.heading}>
            Discover
          </Text>

          <TextInput
            accessibilityLabel="Search games by title"
            placeholder="Search games by title"
            placeholderTextColor="#aeb7c8"
            value={searchQuery}
            onChangeText={setSearchQuery}
            style={[styles.card, styles.title]}
          />

          {/* This loop only makes the four filter buttons. */}
          <View style={styles.buttonRow}>
            {statusFilters.map((filter) => {
              const isSelected = statusFilter === filter;

              return (
                <Pressable
                  key={filter}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => setStatusFilter(filter)}
                  style={[
                    styles.statusButton,
                    isSelected && styles.selectedStatusButton,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusLabel,
                      isSelected && styles.selectedStatusLabel,
                    ]}
                  >
                    {filter}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Pick one list to show after all four buttons are rendered. */}
          {searchIGDB ? (
            <IGDBSearch
              key={igdbQuery}
              query={igdbQuery}
              catalogUrl={CATALOG_URL}
              gameStatuses={gameStatuses}
              gameRatings={gameRatings}
            />
          ) : (
            <>
              {catalog === null && !catalogError && (
                <Text style={styles.year}>Loading games…</Text>
              )}

              {catalogError && (
                <Text style={styles.year}>
                  Could not load games. Make sure the Go server is running,
                  then refresh.
                </Text>
              )}

              {savedIGDB.loading && (
              <Text style={styles.year}>Loading saved games…</Text>
              )}

              {savedIGDB.failed && (
                <Text style={styles.year}>
                  Some saved games could not be loaded. Check that Go is running.
                </Text>
              )}

              {catalog !== null &&
                !savedIGDB.loading &&
                !savedIGDB.failed &&
                visibleGames.length === 0 && (
                  <Text style={styles.year}>
                    {gamesInView.length === 0
                      ? 'No games in this list yet.'
                      : 'No games match your search.'}
                  </Text>
                )}

              {visibleGames.map((game) => {
                const status = gameStatuses[game.id];
                const rating = gameRatings[game.id];

                return (
                  <Pressable
                    key={game.id}
                    accessibilityRole="button"
                    onPress={() =>
                      router.push({
                        pathname: '/games/[id]',
                        params: { id: game.id },
                      })
                    }
                    style={styles.card}
                  >
                    <Text style={styles.title}>{game.title}</Text>
                    <Text style={styles.year}>
                      {game.year}
                      {status ? ` · ${status}` : ''}
                      {rating !== undefined ? ` · ${rating}/5` : ''}
                    </Text>
                  </Pressable>
                );
              })}
            </>
          )}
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
  description: {
    color: '#ffffff',
    fontSize: 16,
    lineHeight: 24,
    marginTop: 8,
    marginBottom: 8,
  },
  // Let the filters and rating buttons wrap on smaller screens.
  buttonRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statusButton: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: '#2a3040',
  },
  selectedStatusButton: {
    backgroundColor: '#b4f06a',
  },
  statusLabel: {
    color: '#ffffff',
    fontWeight: '600',
  },
  selectedStatusLabel: {
    color: '#101218',
  },
});