import Database, { type Database as DatabaseType, type Statement } from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

// Get __dirname equivalent in ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Database file path
const DB_PATH = path.join(__dirname, '../data/app.db');

// Ensure data directory exists
const dataDir = path.dirname(DB_PATH);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

// Initialize database connection
const db: DatabaseType = new Database(DB_PATH);

// Enable WAL mode for concurrent reads
db.pragma('journal_mode = WAL');

// Performance optimizations
db.pragma('synchronous = NORMAL');
db.pragma('cache_size = -64000'); // 64MB cache
db.pragma('temp_store = MEMORY');

// Database schema
export function initializeSchema(): void {
  // Create users table
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Create collections table
  db.exec(`
    CREATE TABLE IF NOT EXISTS collections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      archived INTEGER DEFAULT 0,
      custom_date_label TEXT,
      default_title TEXT,
      default_description TEXT,
      default_cta TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  // Create assets table
  db.exec(`
    CREATE TABLE IF NOT EXISTS assets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      file_path TEXT NOT NULL,
      file_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      original_filename TEXT NOT NULL,
      ai_description TEXT,
      collection_id INTEGER,
      status TEXT DEFAULT 'completed',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (collection_id) REFERENCES collections(id) ON DELETE SET NULL
    );
  `);

  // Create stories table
  db.exec(`
    CREATE TABLE IF NOT EXISTS stories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      asset_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      image_url TEXT NOT NULL,
      prompt TEXT,
      ai_provider TEXT NOT NULL,
      generation_time_ms INTEGER,
      title TEXT,
      description TEXT,
      cta_text TEXT,
      text_config TEXT,
      background_prompt TEXT,
      background_s3_url TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  // Add background_s3_url column if it doesn't exist (migration)
  try {
    db.exec(`ALTER TABLE stories ADD COLUMN background_s3_url TEXT;`);
  } catch {
    // Column already exists, ignore error
  }

  // Add collection_id column to assets if it doesn't exist (migration)
  try {
    db.exec(`ALTER TABLE assets ADD COLUMN collection_id INTEGER REFERENCES collections(id) ON DELETE SET NULL;`);
  } catch {
    // Column already exists, ignore error
  }

  // Add status column to assets if it doesn't exist (migration)
  try {
    db.exec(`ALTER TABLE assets ADD COLUMN status TEXT DEFAULT 'completed';`);
  } catch {
    // Column already exists, ignore error
  }

  // Add archived column to collections if it doesn't exist (migration)
  try {
    db.exec(`ALTER TABLE collections ADD COLUMN archived INTEGER DEFAULT 0;`);
  } catch {
    // Column already exists, ignore error
  }

  // Add custom_date_label column to collections if it doesn't exist (migration)
  try {
    db.exec(`ALTER TABLE collections ADD COLUMN custom_date_label TEXT;`);
  } catch {
    // Column already exists, ignore error
  }

  // Add default_title column to collections if it doesn't exist (migration)
  try {
    db.exec(`ALTER TABLE collections ADD COLUMN default_title TEXT;`);
  } catch {
    // Column already exists, ignore error
  }

  // Add default_description column to collections if it doesn't exist (migration)
  try {
    db.exec(`ALTER TABLE collections ADD COLUMN default_description TEXT;`);
  } catch {
    // Column already exists, ignore error
  }

  // Add default_cta column to collections if it doesn't exist (migration)
  try {
    db.exec(`ALTER TABLE collections ADD COLUMN default_cta TEXT;`);
  } catch {
    // Column already exists, ignore error
  }

  // Create background_cache table (no FK constraints - used for caching generated backgrounds)
  // This table stores cached background images keyed by prompt hash to avoid regenerating
  // identical backgrounds. It has no FK constraints since cache entries are independent
  // of users/assets and should persist even if those records are deleted.
  db.exec(`
    CREATE TABLE IF NOT EXISTS background_cache (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      prompt_hash TEXT UNIQUE NOT NULL,
      background_s3_url TEXT NOT NULL,
      ai_provider TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Create brand_assets table
  db.exec(`
    CREATE TABLE IF NOT EXISTS brand_assets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      name TEXT NOT NULL,
      value TEXT NOT NULL,
      metadata TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Create indexes
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_assets_user ON assets(user_id);
    CREATE INDEX IF NOT EXISTS idx_assets_collection ON assets(collection_id);
    CREATE INDEX IF NOT EXISTS idx_stories_asset ON stories(asset_id);
    CREATE INDEX IF NOT EXISTS idx_stories_user ON stories(user_id);
    CREATE INDEX IF NOT EXISTS idx_brand_type ON brand_assets(type);
    CREATE INDEX IF NOT EXISTS idx_stories_background_prompt ON stories(background_prompt);
    CREATE INDEX IF NOT EXISTS idx_background_cache_prompt ON background_cache(prompt_hash);
    CREATE INDEX IF NOT EXISTS idx_collections_user ON collections(user_id);
    CREATE INDEX IF NOT EXISTS idx_collections_archived ON collections(archived);
  `);

  console.log('✓ Database schema initialized successfully');
}

// Prepared statements type definition
export interface PreparedStatements {
  createUser: Statement;
  getUserByEmail: Statement;
  getUserById: Statement;
  createAsset: Statement;
  createAssetWithCollection: Statement;
  createAssetWithCollectionAndStatus: Statement;
  getAssetById: Statement;
  getAssetsByUser: Statement;
  updateAssetDescription: Statement;
  createStory: Statement;
  saveStory: Statement;
  getStoryById: Statement;
  getStoriesByUser: Statement;
  getStoriesByAsset: Statement;
  updateStoryBackgroundPrompt: Statement;
  updateStoryBackgroundUrl: Statement;
  updateStoryText: Statement;
  getCachedBackground: Statement;
  cacheBackground: Statement;
  createBrandAsset: Statement;
  getBrandAssetsByType: Statement;
  getAllBrandAssets: Statement;
  createCollection: Statement;
  getCollectionById: Statement;
  getAssetsByCollection: Statement;
  renameCollection: Statement;
  archiveCollection: Statement;
  updateCollectionDefaultText: Statement;
  updateCollectionCustomDateLabel: Statement;
  getStoriesByCollectionAssets: Statement;
  getCollectionsByUser: Statement;
  getCollectionsByUserWithSearch: Statement;
  getCollectionsCount: Statement;
  getCollectionsCountWithSearch: Statement;
  getArchivedCollectionsByUser: Statement;
  getArchivedCollectionsByUserWithSearch: Statement;
  getArchivedCollectionsCount: Statement;
  getArchivedCollectionsCountWithSearch: Statement;
}

// Lazy-loaded prepared statements (created after schema initialization)
let _statements: PreparedStatements | null = null;

export function getStatements(): PreparedStatements {
  if (!_statements) {
    _statements = {
      // User operations
      createUser: db.prepare('INSERT INTO users (email) VALUES (?)'),
      getUserByEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
      getUserById: db.prepare('SELECT * FROM users WHERE id = ?'),

      // Asset operations
      createAsset: db.prepare(`
        INSERT INTO assets (user_id, file_path, file_type, file_size, original_filename)
        VALUES (?, ?, ?, ?, ?)
      `),
      createAssetWithCollection: db.prepare(`
        INSERT INTO assets (user_id, file_path, file_type, file_size, original_filename, collection_id)
        VALUES (?, ?, ?, ?, ?, ?)
      `),
      createAssetWithCollectionAndStatus: db.prepare(`
        INSERT INTO assets (user_id, file_path, file_type, file_size, original_filename, collection_id, status)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `),
      getAssetById: db.prepare('SELECT * FROM assets WHERE id = ?'),
      getAssetsByUser: db.prepare('SELECT * FROM assets WHERE user_id = ? ORDER BY created_at DESC'),
      updateAssetDescription: db.prepare('UPDATE assets SET ai_description = ? WHERE id = ?'),

      // Story operations
      createStory: db.prepare(`
        INSERT INTO stories (asset_id, user_id, image_url, prompt, ai_provider, generation_time_ms)
        VALUES (?, ?, ?, ?, ?, ?)
      `),
      saveStory: db.prepare(`
        INSERT INTO stories (asset_id, user_id, image_url, title, description, cta_text, text_config)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `),
      getStoryById: db.prepare('SELECT * FROM stories WHERE id = ?'),
      getStoriesByUser: db.prepare('SELECT * FROM stories WHERE user_id = ? ORDER BY created_at DESC'),
      getStoriesByAsset: db.prepare('SELECT * FROM stories WHERE asset_id = ? ORDER BY created_at DESC'),
      updateStoryBackgroundPrompt: db.prepare('UPDATE stories SET background_prompt = ? WHERE id = ?'),
      updateStoryBackgroundUrl: db.prepare('UPDATE stories SET background_s3_url = ? WHERE id = ?'),
      updateStoryText: db.prepare(`
        UPDATE stories
        SET title = ?, description = ?, cta_text = ?
        WHERE id = ?
      `),

      // Background cache operations - uses dedicated background_cache table
      // Query: SELECT background_s3_url FROM background_cache WHERE prompt_hash = ?
      getCachedBackground: db.prepare('SELECT background_s3_url FROM background_cache WHERE prompt_hash = ?'),
      // Insert/Update: INSERT OR REPLACE INTO background_cache (prompt_hash, background_s3_url, ai_provider) VALUES (?, ?, ?)
      cacheBackground: db.prepare(`
        INSERT OR REPLACE INTO background_cache (prompt_hash, background_s3_url, ai_provider)
        VALUES (?, ?, ?)
      `),

      // Brand asset operations
      createBrandAsset: db.prepare(`
        INSERT INTO brand_assets (type, name, value, metadata)
        VALUES (?, ?, ?, ?)
      `),
      getBrandAssetsByType: db.prepare('SELECT * FROM brand_assets WHERE type = ?'),
      getAllBrandAssets: db.prepare('SELECT * FROM brand_assets ORDER BY created_at DESC'),

      // Collection operations
      createCollection: db.prepare(`
        INSERT INTO collections (user_id, name)
        VALUES (?, ?)
      `),
      getCollectionById: db.prepare('SELECT * FROM collections WHERE id = ?'),
      getAssetsByCollection: db.prepare('SELECT * FROM assets WHERE collection_id = ? ORDER BY created_at ASC'),
      renameCollection: db.prepare(`
        UPDATE collections
        SET name = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `),
      archiveCollection: db.prepare(`
        UPDATE collections
        SET archived = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `),
      updateCollectionDefaultText: db.prepare(`
        UPDATE collections
        SET default_title = ?, default_description = ?, default_cta = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `),
      updateCollectionCustomDateLabel: db.prepare(`
        UPDATE collections
        SET custom_date_label = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `),
      getStoriesByCollectionAssets: db.prepare(`
        SELECT s.* FROM stories s
        INNER JOIN assets a ON s.asset_id = a.id
        WHERE a.collection_id = ?
        ORDER BY s.created_at DESC
      `),
      getCollectionsByUser: db.prepare(`
        SELECT c.*, COUNT(a.id) as asset_count
        FROM collections c
        LEFT JOIN assets a ON c.id = a.collection_id
        WHERE c.user_id = ? AND c.archived = 0
        GROUP BY c.id
        ORDER BY c.created_at DESC
        LIMIT ? OFFSET ?
      `),
      getCollectionsByUserWithSearch: db.prepare(`
        SELECT c.*, COUNT(a.id) as asset_count
        FROM collections c
        LEFT JOIN assets a ON c.id = a.collection_id
        WHERE c.user_id = ? AND c.archived = 0 AND c.name LIKE ?
        GROUP BY c.id
        ORDER BY c.created_at DESC
        LIMIT ? OFFSET ?
      `),
      getCollectionsCount: db.prepare(`
        SELECT COUNT(*) as count
        FROM collections
        WHERE user_id = ? AND archived = 0
      `),
      getCollectionsCountWithSearch: db.prepare(`
        SELECT COUNT(*) as count
        FROM collections
        WHERE user_id = ? AND archived = 0 AND name LIKE ?
      `),
      getArchivedCollectionsByUser: db.prepare(`
        SELECT c.*, COUNT(a.id) as asset_count
        FROM collections c
        LEFT JOIN assets a ON c.id = a.collection_id
        WHERE c.user_id = ? AND c.archived = 1
        GROUP BY c.id
        ORDER BY c.updated_at DESC
        LIMIT ? OFFSET ?
      `),
      getArchivedCollectionsByUserWithSearch: db.prepare(`
        SELECT c.*, COUNT(a.id) as asset_count
        FROM collections c
        LEFT JOIN assets a ON c.id = a.collection_id
        WHERE c.user_id = ? AND c.archived = 1 AND c.name LIKE ?
        GROUP BY c.id
        ORDER BY c.updated_at DESC
        LIMIT ? OFFSET ?
      `),
      getArchivedCollectionsCount: db.prepare(`
        SELECT COUNT(*) as count
        FROM collections
        WHERE user_id = ? AND archived = 1
      `),
      getArchivedCollectionsCountWithSearch: db.prepare(`
        SELECT COUNT(*) as count
        FROM collections
        WHERE user_id = ? AND archived = 1 AND name LIKE ?
      `),
    };
  }
  return _statements;
}

// Export database instance and connection helper
export { db };
export default db;
