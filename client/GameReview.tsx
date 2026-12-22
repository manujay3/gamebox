import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import React from 'react';

export default function GameReview({ gameId }: { gameId: string }) {
  // Each game gets its own storage key so reviews don't overwrite each other.
  const storageKey = `gamebox:review:${gameId}`;

  const [draft, setDraft] = useState('');
  const [savedReview, setSavedReview] = useState('');
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;

    async function loadReview() {
      try {
        const review = (await AsyncStorage.getItem(storageKey)) ?? '';
        if (!active) return;

        // Start the editor with whatever was saved last time.
        setDraft(review);
        setSavedReview(review);
        setReady(true);
      } catch {
        if (active) setMessage('Could not load your review.');
      }
    }

    void loadReview();

    return () => {
      active = false;
    };
  }, [storageKey]);

  const review = draft.trim();
  const canSave = ready && !saving && review !== savedReview;

  async function saveReview() {
    if (!canSave) return;

    setSaving(true);
    setMessage('');

    try {
      // Clearing the text and saving removes the old review.
      if (review === '') {
        await AsyncStorage.removeItem(storageKey);
      } else {
        await AsyncStorage.setItem(storageKey, review);
      }

      setDraft(review);
      setSavedReview(review);
      setMessage(review === '' ? 'Review removed.' : 'Review saved.');
    } catch {
      setMessage('Could not save your review. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>
        Your review
      </Text>

      <TextInput
        accessibilityLabel="Your review"
        placeholder="What did you think?"
        placeholderTextColor="#aeb7c8"
        multiline
        editable={ready && !saving}
        value={draft}
        onChangeText={(text) => {
          setDraft(text);
          setMessage('');
        }}
        style={styles.input}
      />

      <Pressable
        accessibilityRole="button"
        disabled={!canSave}
        onPress={saveReview}
        style={[styles.button, !canSave && styles.disabledButton]}
      >
        <Text style={styles.buttonLabel}>
          {saving ? 'Saving…' : 'Save review'}
        </Text>
      </Pressable>

      {message !== '' && <Text style={styles.message}>{message}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 12, gap: 8 },
  heading: { color: '#ffffff', fontSize: 18, fontWeight: '600' },
  input: {
    minHeight: 100,
    backgroundColor: '#2a3040',
    color: '#ffffff',
    borderRadius: 8,
    padding: 12,
    textAlignVertical: 'top',
  },
  button: {
    alignSelf: 'flex-start',
    backgroundColor: '#b4f06a',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  disabledButton: { opacity: 0.5 },
  buttonLabel: { color: '#101218', fontWeight: '600' },
  message: { color: '#aeb7c8' },
});