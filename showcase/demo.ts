/**
 * Demo data for the showcase. Invented tracks and artists, so the screenshots carry nobody's
 * library and no real release.
 */

export interface DemoTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: string;
  key: number; // pitch class, 0 = C
  mode: 0 | 1; // 0 minor, 1 major
  tempo: number;
  energy: number;
  art: [string, string];
}

export const PLAYLIST = {
  id: 'cratedemo0000000000001',
  title: 'Late Night Selects',
  owner: 'Diaton demo',
  art: ['#3b2a6b', '#d0475d'] as [string, string],
};

// Ids are 22 characters, like Spotify's, so every code path that slices uris accepts them.
const id = (n: number) => `cratedemotrack${String(n).padStart(8, '0')}`;

export const TRACKS: DemoTrack[] = [
  {
    id: id(1),
    title: 'Glasshouse',
    artist: 'Mira Sol',
    album: 'Low Light',
    duration: '6:12',
    key: 9,
    mode: 0,
    tempo: 124,
    energy: 71,
    art: ['#1f4e5f', '#7fd1c7'],
  },
  {
    id: id(2),
    title: 'Tidal Lock',
    artist: 'Okafor & Wren',
    album: 'Tidal Lock EP',
    duration: '5:48',
    key: 4,
    mode: 0,
    tempo: 125,
    energy: 74,
    art: ['#2b2d6e', '#8d7cf0'],
  },
  {
    id: id(3),
    title: 'Sodium Nights',
    artist: 'Halden',
    album: 'Afterhours Vol. 3',
    duration: '7:03',
    key: 0,
    mode: 1,
    tempo: 124,
    energy: 68,
    art: ['#5c1f3a', '#f08a5d'],
  },
  {
    id: id(4),
    title: 'Parallax',
    artist: 'Juno Reyes',
    album: 'Parallax',
    duration: '6:30',
    key: 2,
    mode: 0,
    tempo: 126,
    energy: 77,
    art: ['#203a2c', '#9bd770'],
  },
  {
    id: id(5),
    title: 'Paper Moons',
    artist: 'The Lanterns',
    album: 'Paper Moons',
    duration: '4:51',
    key: 7,
    mode: 1,
    tempo: 122,
    energy: 62,
    art: ['#4a3b12', '#f2c94c'],
  },
  {
    id: id(6),
    title: 'Undertow',
    artist: 'Kesi',
    album: 'Undertow',
    duration: '6:44',
    key: 11,
    mode: 0,
    tempo: 127,
    energy: 80,
    art: ['#16324f', '#56ccf2'],
  },
  {
    id: id(7),
    title: 'Velvet Static',
    artist: 'Mira Sol',
    album: 'Low Light',
    duration: '5:59',
    key: 6,
    mode: 0,
    tempo: 128,
    energy: 83,
    art: ['#3d1d4f', '#bb6bd9'],
  },
  {
    id: id(8),
    title: 'Night Bus',
    artist: 'Ardent',
    album: 'Night Bus',
    duration: '5:20',
    key: 5,
    mode: 1,
    tempo: 120,
    energy: 58,
    art: ['#4f2a16', '#eb8c4a'],
  },
  {
    id: id(9),
    title: 'Coastline',
    artist: 'Okafor & Wren',
    album: 'Coastline',
    duration: '6:05',
    key: 9,
    mode: 1,
    tempo: 123,
    energy: 66,
    art: ['#123f3a', '#4ecdc4'],
  },
  {
    id: id(10),
    title: 'Afterimage',
    artist: 'Halden',
    album: 'Afterhours Vol. 3',
    duration: '7:15',
    key: 1,
    mode: 0,
    tempo: 64,
    energy: 72,
    art: ['#2a1f4f', '#7b6cf6'],
  },
];

export const uriOf = (track: DemoTrack) => `spotify:track:${track.id}`;
