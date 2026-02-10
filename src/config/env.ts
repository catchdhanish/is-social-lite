/**
 * Environment Variable Validation
 *
 * Validates all required environment variables at startup
 * to catch configuration issues early before any service initialization.
 */

interface EnvConfig {
  // Server Configuration
  NODE_ENV: string;
  PORT: number;

  // AI Service API Key
  OPENROUTER_API_KEY: string;

  // Launchpad Shared S3 Bucket (provided automatically by Launchpad)
  BUCKET_URL: string;

  // Optional Configuration
  PUBLIC_URL?: string;
}

/**
 * Validates that all required environment variables are present and valid.
 * Throws an error with detailed information if validation fails.
 *
 * @returns Validated environment configuration object
 * @throws Error if required variables are missing or invalid
 */
export function validateEnv(): EnvConfig {
  const missing: string[] = [];

  // Required variables
  const requiredVars = [
    'NODE_ENV',
    'PORT',
    'OPENROUTER_API_KEY',
    'BUCKET_URL',
  ];

  // Check for missing required variables
  for (const varName of requiredVars) {
    if (!process.env[varName]) {
      missing.push(varName);
    }
  }

  // Throw error if any required variables are missing
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}\n` +
      'Please check your .env file and ensure all required variables are set.\n' +
      'See .env.example for reference.\n\n' +
      'Note: BUCKET_URL is automatically provided by Launchpad when deployed.'
    );
  }

  // Parse PORT to number and validate
  const port = parseInt(process.env['PORT'] || '3000', 10);
  if (isNaN(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT value: ${process.env['PORT']}. Must be a number between 1 and 65535.`);
  }

  // Validate NODE_ENV is one of the expected values
  const nodeEnv = process.env['NODE_ENV'] || 'development';
  const validNodeEnvs = ['development', 'production', 'test'];
  if (!validNodeEnvs.includes(nodeEnv)) {
    console.warn(`Warning: NODE_ENV="${nodeEnv}" is not a standard value. Expected: ${validNodeEnvs.join(', ')}`);
  }

  // Build validated config object
  const config: EnvConfig = {
    NODE_ENV: nodeEnv,
    PORT: port,
    OPENROUTER_API_KEY: process.env['OPENROUTER_API_KEY']!,
    BUCKET_URL: process.env['BUCKET_URL']!,
  };

  // Add optional variables if present
  if (process.env['PUBLIC_URL']) {
    config.PUBLIC_URL = process.env['PUBLIC_URL'];
  }

  return config;
}

/**
 * Logs validated configuration (with secrets redacted) for debugging.
 * Safe to call in production - sensitive values are masked.
 *
 * @param config - Validated environment configuration
 */
export function logConfig(config: EnvConfig): void {
  console.log('✓ Environment validation passed');
  console.log('Configuration:');
  console.log(`  NODE_ENV: ${config.NODE_ENV}`);
  console.log(`  PORT: ${config.PORT}`);
  console.log(`  OPENROUTER_API_KEY: ${redactSecret(config.OPENROUTER_API_KEY)}`);
  console.log(`  BUCKET_URL: ${config.BUCKET_URL}`);

  if (config.PUBLIC_URL) {
    console.log(`  PUBLIC_URL: ${config.PUBLIC_URL}`);
  }
}

/**
 * Redacts a secret by showing only the first 4 and last 4 characters.
 * Used for logging sensitive values safely.
 *
 * @param secret - The secret string to redact
 * @returns Redacted string (e.g., "sk-1234...5678")
 */
function redactSecret(secret: string): string {
  if (secret.length <= 8) {
    return '****';
  }

  const firstFour = secret.slice(0, 4);
  const lastFour = secret.slice(-4);
  return `${firstFour}...${lastFour}`;
}
