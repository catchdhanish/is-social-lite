import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

// Get __dirname equivalent in ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Database file path
const DB_PATH = path.join(__dirname, '../data/app.db');

const db = new Database(DB_PATH);

console.log('Starting migration: Add default text settings to collections...');

try {
  db.exec('BEGIN TRANSACTION');

  // Add default_title column if it doesn't exist
  try {
    db.exec(`ALTER TABLE collections ADD COLUMN default_title TEXT;`);
    console.log('✓ Added default_title column');
  } catch (error) {
    if (error instanceof Error && error.message.includes('duplicate column name')) {
      console.log('⚠ default_title column already exists, skipping');
    } else {
      throw error;
    }
  }

  // Add default_description column if it doesn't exist
  try {
    db.exec(`ALTER TABLE collections ADD COLUMN default_description TEXT;`);
    console.log('✓ Added default_description column');
  } catch (error) {
    if (error instanceof Error && error.message.includes('duplicate column name')) {
      console.log('⚠ default_description column already exists, skipping');
    } else {
      throw error;
    }
  }

  // Add default_cta column if it doesn't exist
  try {
    db.exec(`ALTER TABLE collections ADD COLUMN default_cta TEXT;`);
    console.log('✓ Added default_cta column');
  } catch (error) {
    if (error instanceof Error && error.message.includes('duplicate column name')) {
      console.log('⚠ default_cta column already exists, skipping');
    } else {
      throw error;
    }
  }

  db.exec('COMMIT');
  console.log('✓ Migration completed successfully');
} catch (error) {
  db.exec('ROLLBACK');
  console.error('✗ Migration failed:', error);
  throw error;
} finally {
  db.close();
}
