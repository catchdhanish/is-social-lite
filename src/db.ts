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
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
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
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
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
    CREATE INDEX IF NOT EXISTS idx_stories_asset ON stories(asset_id);
    CREATE INDEX IF NOT EXISTS idx_stories_user ON stories(user_id);
    CREATE INDEX IF NOT EXISTS idx_brand_type ON brand_assets(type);
  `);

  console.log('✓ Database schema initialized successfully');
}

// Prepared statements type definition
export interface PreparedStatements {
  createUser: Statement;
  getUserByEmail: Statement;
  getUserById: Statement;
  createAsset: Statement;
  getAssetById: Statement;
  getAssetsByUser: Statement;
  updateAssetDescription: Statement;
  createStory: Statement;
  saveStory: Statement;
  getStoryById: Statement;
  getStoriesByUser: Statement;
  getStoriesByAsset: Statement;
  updateStoryBackgroundPrompt: Statement;
  createBrandAsset: Statement;
  getBrandAssetsByType: Statement;
  getAllBrandAssets: Statement;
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

      // Brand asset operations
      createBrandAsset: db.prepare(`
        INSERT INTO brand_assets (type, name, value, metadata)
        VALUES (?, ?, ?, ?)
      `),
      getBrandAssetsByType: db.prepare('SELECT * FROM brand_assets WHERE type = ?'),
      getAllBrandAssets: db.prepare('SELECT * FROM brand_assets ORDER BY created_at DESC'),
    };
  }
  return _statements;
}

// Export database instance and connection helper
export { db };
export default db;
