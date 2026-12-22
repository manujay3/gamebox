import { Link, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import App from '../../App';
import { games } from '../../games';

export default function GameRoute() {
  // On /games/hades, the URL gives us "hades".
  const { id } = useLocalSearchParams<{ id: string }>();

  // Give old links and typos a clear way back to Discover.
  if (!games.some((game) => game.id === id)) {
    return (
      <View style={styles.screen}>
        <Text accessibilityRole="header" style={styles.heading}>
          Game not found
        </Text>
        <Link href="/" replace style={styles.link}>
          Back to Discover
        </Link>
      </View>
    );
  }

  return <App gameId={id} />;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#101218',
    paddingHorizontal: 20,
    paddingTop: 64,
    gap: 12,
  },
  heading: {
    color: '#ffffff',
    fontSize: 24,
    fontWeight: '700',
  },
  link: {
    color: '#b4f06a',
  },
});