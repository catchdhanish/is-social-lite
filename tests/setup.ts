/**
 * Test setup file
 * Runs before all tests to configure environment
 */

import 'dotenv/config';
import { beforeAll } from 'vitest';
import { initializeSchema, getStatements, db } from '../src/db.js';

// Set test environment variables
process.env['NODE_ENV'] = 'test';
process.env['PORT'] = '3001';

// Mock OpenRouter API key if not set
if (!process.env['OPENROUTER_API_KEY']) {
  process.env['OPENROUTER_API_KEY'] = 'test-key-mock';
}

// Mock bucket URL for test S3
if (!process.env['BUCKET_URL']) {
  process.env['BUCKET_URL'] = 'http://localhost:9000';
}

// Initialize database schema and create test user before tests
beforeAll(() => {
  initializeSchema();

  // Disable foreign key checks temporarily to allow placeholder cache entries
  db.pragma('foreign_keys = OFF');

  // Create a test user with id=1 if not exists
  const statements = getStatements();
  try {
    statements.createUser.run('test@example.com');
  } catch {
    // User already exists, ignore error
  }

  // Re-enable foreign key checks
  db.pragma('foreign_keys = ON');
});
