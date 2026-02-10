#!/usr/bin/env tsx
import { initializeSchema, getStatements } from '../src/db.js';

console.log('Seeding database with brand assets...');

// Initialize schema first
initializeSchema();

const statements = getStatements();

// Brand colors data
const colors = [
  { name: 'Teal', value: '#00C1A2', metadata: JSON.stringify({ usage: 'Primary brand color' }) },
  { name: 'Coral', value: '#FF5C5C', metadata: JSON.stringify({ usage: 'Accent color' }) },
  { name: 'Dark', value: '#1A1A1A', metadata: JSON.stringify({ usage: 'Text and backgrounds' }) },
  { name: 'Gray', value: '#6C757D', metadata: JSON.stringify({ usage: 'Secondary text' }) },
  { name: 'Light', value: '#F8F9FA', metadata: JSON.stringify({ usage: 'Background and surfaces' }) },
];

// Brand fonts data
const fonts = [
  { name: 'DM Sans', value: 'DM Sans', metadata: JSON.stringify({ weights: [400, 500, 700], usage: 'Body text' }) },
  { name: 'Clash Display', value: 'Clash Display', metadata: JSON.stringify({ weights: [600, 700], usage: 'Headlines' }) },
];

// Logo placeholders data (file_path will be added in US-023)
const logos = [
  { name: 'Full Horizontal Logo', value: '', metadata: JSON.stringify({ type: 'full-horizontal', description: 'Full logo with icon and wordmark' }) },
  { name: 'Icon Only', value: '', metadata: JSON.stringify({ type: 'icon-only', description: 'LottieFiles icon without text' }) },
  { name: 'Wordmark', value: '', metadata: JSON.stringify({ type: 'wordmark', description: 'Text-only logo' }) },
  { name: 'White Version', value: '', metadata: JSON.stringify({ type: 'white-version', description: 'White logo for dark backgrounds' }) },
];

// Check if brand assets already exist (idempotency check)
const existingAssets = statements.getAllBrandAssets.all() as Array<{ id: number }>;

if (existingAssets.length > 0) {
  console.log('⚠ Brand assets already exist in database. Skipping seed to maintain idempotency.');
  console.log(`Found ${existingAssets.length} existing brand assets.`);
  process.exit(0);
}

// Seed colors
let seededCount = 0;
for (const color of colors) {
  statements.createBrandAsset.run('color', color.name, color.value, color.metadata);
  seededCount++;
}
console.log(`✓ Seeded ${colors.length} brand colors`);

// Seed fonts
for (const font of fonts) {
  statements.createBrandAsset.run('font', font.name, font.value, font.metadata);
  seededCount++;
}
console.log(`✓ Seeded ${fonts.length} brand fonts`);

// Seed logo placeholders
for (const logo of logos) {
  statements.createBrandAsset.run('logo', logo.name, logo.value, logo.metadata);
  seededCount++;
}
console.log(`✓ Seeded ${logos.length} logo placeholders`);

console.log(`\n✅ Database seeding complete! Added ${seededCount} brand assets.`);
