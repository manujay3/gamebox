import { useCallback, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import { games } from './games';
import GameReview from './GameReview';
import React from 'react';

// Keep the original key so we can still read older Want to Play saves.
// Ratings get their own key because they can change independently of status.
const WANT_TO_PLAY_KEY = 'gamebox:want-to-play';
const RATINGS_KEY = 'gamebox:ratings';

const playStatuses = ['Want to Play', 'Playing', 'Played'] as const;
const statusFilters = ['All', ...playStatuses] as const;
const ratingOptions = [1, 2, 3, 4, 5] as const;

type PlayStatus = (typeof playStatuses)[number];
type StatusFilter = (typeof statusFilters)[number];
type Rating = (typeof ratingOptions)[number];

// Both objects use game IDs as keys. A missing key means nothing was set.
type GameStatuses = Partial<Record<string, PlayStatus>>;
type GameRatings = Partial<Record<string, Rating>>;

function parseSavedStatuses(saved: string | null): GameStatuses {
  if (saved === null) return {};

  const data: unknown = JSON.parse(saved);
  const statuses: GameStatuses = {};

  // The first version saved an array of IDs. Every ID meant Want to Play.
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

  // Newer saves map each game ID to a status. Keep the values the UI supports.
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

  // Only keep ratings that match one of our five buttons.
  for (const [id, value] of Object.entries(data)) {
    const rating = ratingOptions.find((option) => option === value);

    if (rating !== undefined) {
      ratings[id] = rating;
    }
  }

  return ratings;
}

export default function App({ gameId }: { gameId?: string } = {}) {
  const [gameStatuses, setGameStatuses] = useState<GameStatuses>({});
  const [gameRatings, setGameRatings] = useState<GameRatings>({});
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [storageReady, setStorageReady] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);

  // The details route passes a game ID. Discover opens without one.
  const selectedGame = games.find((game) => game.id === gameId);

  // Choose the status list first so search only looks through that list.
  const gamesInView =
    statusFilter === 'All'
      ? games
      : games.filter((game) => gameStatuses[game.id] === statusFilter);

  // Extra spaces and capital letters shouldn't change the results.
  const normalizedQuery = searchQuery.trim().toLowerCase();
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
          // Read both together whenever the current screen comes into view.
          const [savedStatuses, savedRatings] = await Promise.all([
            AsyncStorage.getItem(WANT_TO_PLAY_KEY),
            AsyncStorage.getItem(RATINGS_KEY),
          ]);

          // The user might have left the screen while storage was loading.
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
    // Copy the object before changing one game's entry.
    const nextStatuses = { ...gameStatuses };

    // Tapping the selected status clears it.
    if (nextStatuses[id] === status) {
      delete nextStatuses[id];
    } else {
      nextStatuses[id] = status;
    }

    setIsSaving(true);
    setStorageError(null);

    try {
      // Update the screen once the save goes through.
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
    // A game link opened directly might have no previous screen.
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }

  // Wait for the old data to load before letting a button overwrite it.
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

          {/* The game ID gives each game its own review editor and saved text. */}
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

          {/* An empty list and a search with no matches get different messages. */}
          {visibleGames.length === 0 && (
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
  // Filters and ratings can wrap onto another row on smaller screens.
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