#!/usr/bin/env tsx
/**
 * Mock S3 Server for Local Development
 *
 * Provides a simple HTTP server that mimics S3 bucket behavior:
 * - PUT /{key} - Upload a file
 * - GET /{key} - Download a file
 * - HEAD / - Health check
 *
 * Files are stored in memory (not persisted).
 */

import express from 'express';
import cors from 'cors';

const app = express();
const PORT = 9000;

// In-memory storage for uploaded files
const storage = new Map<string, { data: Buffer; contentType: string }>();

// Enable CORS for all origins with explicit configuration
app.use(cors({
  origin: '*',
  methods: ['GET', 'HEAD', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Content-Length'],
  exposedHeaders: ['Content-Type', 'Content-Length'],
}));

// Parse raw body for PUT requests
app.use(express.raw({ type: '*/*', limit: '50mb' }));

/**
 * HEAD / - Health check
 */
app.head('/', (_req, res) => {
  res.status(200).send();
});

/**
 * GET / - List files (for debugging)
 */
app.get('/', (_req, res) => {
  const files = Array.from(storage.keys());
  res.json({
    message: 'Mock S3 Server',
    filesStored: storage.size,
    files: files,
  });
});

/**
 * PUT /{key} - Upload a file
 */
app.put('/*', (req, res) => {
  const key = req.path.slice(1); // Remove leading slash
  const contentType = req.headers['content-type'] || 'application/octet-stream';

  if (!key) {
    res.status(400).json({ error: 'Missing file key' });
    return;
  }

  // Store the file
  storage.set(key, {
    data: req.body as Buffer,
    contentType,
  });

  console.log(`✓ Uploaded: ${key} (${contentType}, ${(req.body as Buffer).length} bytes)`);

  res.status(200).send();
});

/**
 * GET /{key} - Download a file
 */
app.get('/*', (req, res) => {
  const key = req.path.slice(1); // Remove leading slash

  if (!key) {
    res.status(400).json({ error: 'Missing file key' });
    return;
  }

  const file = storage.get(key);

  if (!file) {
    res.status(404).json({ error: 'File not found' });
    return;
  }

  res.setHeader('Content-Type', file.contentType);
  res.send(file.data);
});

/**
 * HEAD /{key} - Check if file exists
 */
app.head('/*', (req, res) => {
  const key = req.path.slice(1);

  const file = storage.get(key);

  if (!file) {
    res.status(404).send();
    return;
  }

  res.setHeader('Content-Type', file.contentType);
  res.setHeader('Content-Length', file.data.length.toString());
  res.status(200).send();
});

/**
 * DELETE /{key} - Delete a file
 */
app.delete('/*', (req, res) => {
  const key = req.path.slice(1);

  if (!key) {
    res.status(400).json({ error: 'Missing file key' });
    return;
  }

  const deleted = storage.delete(key);

  if (!deleted) {
    res.status(404).json({ error: 'File not found' });
    return;
  }

  console.log(`✓ Deleted: ${key}`);
  res.status(204).send();
});

// Start server
app.listen(PORT, () => {
  console.log('╔═══════════════════════════════════════════════════╗');
  console.log('║         Mock S3 Server (Development)              ║');
  console.log('╚═══════════════════════════════════════════════════╝');
  console.log(`🚀 Running on http://localhost:${PORT}`);
  console.log(`📦 Files stored in memory (not persisted)`);
  console.log(`📋 List files: http://localhost:${PORT}/`);
  console.log('');
  console.log('Press Ctrl+C to stop');
});
