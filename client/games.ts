export type Game = {
  id: string;
  title: string;
  year: number;
  genre: string;
  description: string;
};

// Keep the IDs the same because URLs and Want to Play both use them.
export const games: Game[] = [
  {
    id: 'hades',
    title: 'Hades',
    year: 2020,
    genre: 'Action roguelike',
    description:
      'Fight your way out of the underworld and try different powers on each escape attempt.',
  },
  {
    id: 'celeste',
    title: 'Celeste',
    year: 2018,
    genre: 'Platformer',
    description:
      'Help Madeline climb a mountain through levels built around precise jumps and dashes.',
  },
  {
    id: 'portal-2',
    title: 'Portal 2',
    year: 2011,
    genre: 'Puzzle',
    description:
      'Use a portal gun to solve puzzles in Aperture Science, with a solo campaign and a separate co-op campaign.',
  },
];