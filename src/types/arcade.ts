export type SyncStatus =
  | 'local_only'
  | 'pending'
  | 'syncing'
  | 'synced'
  | 'failed'
  | 'conflict';

export type GameGenre =
  | 'Arcade'
  | 'Sports'
  | 'Strategy'
  | 'Shooter'
  | 'Puzzle'
  | 'Runner'
  | 'Logic';

export type GameSourceType = 'original' | 'open-source';

export type GameIntegrationMode = 'native' | 'iframe';
export type GameIntegrationStatus = 'verified' | 'experimental' | 'disabled';

export interface GameMetadata {
  id: string;
  slug: string;
  title: string;
  version: string;
  genre: GameGenre;
  thumbnail: string | null;
  bespokeArt?: string;
  sourceType: GameSourceType;
  license: string;
  originalAuthor: string;
  sourceRepository: string;
  attributionRequirements: string;
  integrationStatus: GameIntegrationStatus;
  integrationMode?: GameIntegrationMode;
  iframeSrc?: string;
  iframeAspect?: 'landscape' | 'square';
  supportsPauseMessage?: boolean;
  minPlayers: number;
  maxPlayers: number;
  offlineCompatible: boolean;
  essential: boolean;
  downloadSizeKB: number;
  multiplayerSupported: boolean;
  saveSupported: boolean;
  saveSchemaVersion: number;
  requiredAssets: string[];
  requiredCapabilities: ('canvas' | 'audio' | 'keyboard' | 'touch' | 'websocket')[];
  controlsSummary: string;
  description: string;
  accentColor: '#FFE14D' | '#FF70A6' | '#6685FF' | '#B7F7A8';
}

export interface LocalRecordBase {
  id: string;
  gameId: string;
  createdAt: number;
  updatedAt: number;
  schemaVersion: number;
  syncStatus: SyncStatus;
}

export interface LocalGuestProfile extends LocalRecordBase {
  guestId: string;
  displayName: string;
  avatarColor: string;
  xp: number;
  level: number;
  migratedToUid?: string;
}

export interface LocalGameSave extends LocalRecordBase {
  ownerId: string;
  payload: Record<string, unknown>;
  score: number;
  label: string;
}

export interface LocalGameSession extends LocalRecordBase {
  ownerId: string;
  mode: 'single' | 'local-2p' | 'online-1v1';
  score: number;
  durationSec: number;
  completed: boolean;
  verified: boolean;
}

export interface LocalScore extends LocalRecordBase {
  ownerId: string;
  playerName: string;
  score: number;
  mode: string;
  verified: boolean;
}

export interface LocalAchievement extends LocalRecordBase {
  ownerId: string;
  achievementId: string;
  title: string;
  description: string;
  xpReward: number;
  unlockedAt: number;
}

export interface SyncQueueItem extends LocalRecordBase {
  idempotencyKey: string;
  entityType: 'game_save' | 'favorite' | 'preference' | 'session';
  entityId: string;
  payload: Record<string, unknown>;
  attempts: number;
  lastError?: string;
  nextRetryAt: number;
}

export interface DownloadedGameRecord extends LocalRecordBase {
  version: string;
  sizeBytes: number;
  status: 'downloading' | 'ready' | 'error';
  progress: number;
  cachedAssets: string[];
}

export interface UserPreferenceRecord extends LocalRecordBase {
  ownerId: string;
  soundEnabled: boolean;
  reducedMotion: boolean;
  touchControlsMode: 'auto' | 'always' | 'off';
  favorites: string[];
}

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  gameId: string;
  xpReward: number;
  conditionLabel: string;
}
