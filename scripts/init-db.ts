#!/usr/bin/env tsx
import { initializeSchema } from '../src/db.js';

console.log('Initializing database schema...');
initializeSchema();
console.log('Database initialization complete!');
