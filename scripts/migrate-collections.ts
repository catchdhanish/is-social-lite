#!/usr/bin/env tsx
import { db } from '../src/db.js';

console.log('Running collections migration...');

// Begin transaction
db.exec('BEGIN TRANSACTION');

try {
  // 1. Create collections table if not exists
  db.exec(`
    CREATE TABLE IF NOT EXISTS collections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      archived INTEGER DEFAULT 0,
      custom_date_label TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);
  console.log('✓ Created collections table (if not exists)');

  // 2. Add collection_id column to assets table (nullable for backwards compatibility)
  const assetsTableInfo = db.prepare("PRAGMA table_info(assets)").all() as Array<{ name: string }>;
  const hasCollectionId = assetsTableInfo.some(col => col.name === 'collection_id');

  if (!hasCollectionId) {
    db.exec('ALTER TABLE assets ADD COLUMN collection_id INTEGER REFERENCES collections(id) ON DELETE SET NULL');
    console.log('✓ Added collection_id column to assets table');
  } else {
    console.log('✓ collection_id column already exists in assets table');
  }

  // 3. Add status column to assets table (pending, processing, completed, error)
  const hasStatus = assetsTableInfo.some(col => col.name === 'status');

  if (!hasStatus) {
    db.exec("ALTER TABLE assets ADD COLUMN status TEXT DEFAULT 'completed'");
    console.log('✓ Added status column to assets table');
  } else {
    console.log('✓ status column already exists in assets table');
  }

  // 4. Create index on collection_id for performance
  db.exec('CREATE INDEX IF NOT EXISTS idx_assets_collection ON assets(collection_id)');
  console.log('✓ Created index on assets.collection_id');

  // 5. Create index on user_id for collections
  db.exec('CREATE INDEX IF NOT EXISTS idx_collections_user ON collections(user_id)');
  console.log('✓ Created index on collections.user_id');

  // 6. Create index on archived status for collections
  db.exec('CREATE INDEX IF NOT EXISTS idx_collections_archived ON collections(archived)');
  console.log('✓ Created index on collections.archived');

  // Commit transaction
  db.exec('COMMIT');
  console.log('\n✅ Collections migration complete!');
} catch (error) {
  // Rollback on error
  db.exec('ROLLBACK');
  console.error('❌ Migration failed:', error);
  process.exit(1);
}
