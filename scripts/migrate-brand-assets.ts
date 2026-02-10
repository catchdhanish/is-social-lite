#!/usr/bin/env tsx
import { db } from '../src/db.js';

console.log('Migrating brand_assets table schema...');

// Check if old schema exists
const tableInfo = db.prepare("PRAGMA table_info(brand_assets)").all() as Array<{ name: string }>;
const hasOldSchema = tableInfo.some(col => col.name === 'asset_type');

if (!hasOldSchema) {
  console.log('✓ Table already has new schema. No migration needed.');
  process.exit(0);
}

console.log('Old schema detected. Performing migration...');

// Begin transaction
db.exec('BEGIN TRANSACTION');

try {
  // Rename old table
  db.exec('ALTER TABLE brand_assets RENAME TO brand_assets_old');
  console.log('✓ Renamed old table to brand_assets_old');

  // Drop old index if it exists
  db.exec('DROP INDEX IF EXISTS idx_brand_type');
  console.log('✓ Dropped old index');

  // Create new table with correct schema
  db.exec(`
    CREATE TABLE brand_assets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      name TEXT NOT NULL,
      value TEXT NOT NULL,
      metadata TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
  console.log('✓ Created new brand_assets table');

  // Recreate index
  db.exec('CREATE INDEX idx_brand_type ON brand_assets(type)');
  console.log('✓ Created index on type column');

  // Drop old table (no data to migrate since this is pre-seed)
  db.exec('DROP TABLE brand_assets_old');
  console.log('✓ Dropped old table');

  // Commit transaction
  db.exec('COMMIT');
  console.log('\n✅ Migration complete!');
} catch (error) {
  // Rollback on error
  db.exec('ROLLBACK');
  console.error('❌ Migration failed:', error);
  process.exit(1);
}
