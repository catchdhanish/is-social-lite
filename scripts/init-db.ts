#!/usr/bin/env tsx
import { initializeSchema, getStatements, db } from '../src/db.js';

console.log('Initializing database schema...');

// Initialize schema (idempotent - safe to run multiple times)
initializeSchema();

// Create default user if not exists (idempotent)
const statements = getStatements();

// Check if default user already exists
const existingUser = statements.getUserById.get(1) as { id: number; email: string } | undefined;

if (existingUser) {
  console.log(`✓ Default user already exists: ${existingUser.email}`);
} else {
  // Temporarily disable foreign keys for initial setup
  db.pragma('foreign_keys = OFF');

  try {
    statements.createUser.run('dev@localhost');
    console.log('✓ Created default user: dev@localhost (id=1)');
  } catch (error) {
    console.error('⚠ Could not create default user:', error);
  }

  // Re-enable foreign keys
  db.pragma('foreign_keys = ON');
}

console.log('✅ Database initialization complete!');
