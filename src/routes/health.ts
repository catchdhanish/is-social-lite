import express, { type Request, type Response } from 'express';
import { db } from '../db.js';

const router = express.Router();

/**
 * Health check status type
 */
type HealthStatus = 'ok' | 'degraded' | 'down';

/**
 * Individual check result
 */
interface CheckResult {
  status: 'ok' | 'error';
  message?: string;
  responseTime?: number;
}

/**
 * Health check response
 */
interface HealthResponse {
  status: HealthStatus;
  timestamp: string;
  checks: {
    database: CheckResult;
    s3: CheckResult;
    openrouterApi: CheckResult;
  };
}

/**
 * Check database connection with a simple query
 */
async function checkDatabase(): Promise<CheckResult> {
  const start = Date.now();
  try {
    // Simple query to verify database connection
    const result = db.prepare('SELECT 1 AS health_check').get() as { health_check: number } | undefined;
    const responseTime = Date.now() - start;

    if (result && result.health_check === 1) {
      return { status: 'ok', responseTime };
    } else {
      return { status: 'error', message: 'Unexpected query result', responseTime };
    }
  } catch (error) {
    const responseTime = Date.now() - start;
    return {
      status: 'error',
      message: error instanceof Error ? error.message : 'Unknown database error',
      responseTime,
    };
  }
}

/**
 * Check S3 bucket access with a simple HTTP HEAD request
 */
async function checkS3(): Promise<CheckResult> {
  const start = Date.now();
  try {
    const bucketUrl = process.env['BUCKET_URL'];

    if (!bucketUrl) {
      return {
        status: 'error',
        message: 'Missing BUCKET_URL environment variable',
        responseTime: Date.now() - start,
      };
    }

    // Simple HEAD request to check if bucket is accessible
    const response = await fetch(bucketUrl, { method: 'HEAD' });

    const responseTime = Date.now() - start;

    if (response.ok || response.status === 404 || response.status === 403) {
      // 404 or 403 means bucket exists but object doesn't (which is fine for health check)
      return { status: 'ok', responseTime };
    }

    return {
      status: 'error',
      message: `HTTP ${response.status}: ${response.statusText}`,
      responseTime,
    };
  } catch (error) {
    const responseTime = Date.now() - start;
    return {
      status: 'error',
      message: error instanceof Error ? error.message : 'S3 access failed',
      responseTime,
    };
  }
}

/**
 * GET /health - Health check endpoint with dependency checks
 * Returns 200 if status='ok', 503 if status='down'
 */
router.get('/', async (_req: Request, res: Response) => {
  try {
    // Run health checks in parallel
    const [databaseCheck, s3Check] = await Promise.all([
      checkDatabase(),
      checkS3(),
    ]);

    // OpenRouter API is NOT checked to avoid unnecessary API calls
    const openrouterApiCheck: CheckResult = { status: 'ok', message: 'Not checked' };

    // Determine overall health status
    let status: HealthStatus = 'ok';
    const criticalChecks = [databaseCheck, s3Check];
    const hasError = criticalChecks.some(check => check.status === 'error');

    if (hasError) {
      // If any critical service is down, overall status is 'down'
      status = 'down';
    }

    // Build response
    const response: HealthResponse = {
      status,
      timestamp: new Date().toISOString(),
      checks: {
        database: databaseCheck,
        s3: s3Check,
        openrouterApi: openrouterApiCheck,
      },
    };

    // Return appropriate HTTP status code
    const httpStatus = status === 'down' ? 503 : 200;
    res.status(httpStatus).json(response);
  } catch (_error) {
    // Unexpected error in health check itself
    res.status(503).json({
      status: 'down',
      timestamp: new Date().toISOString(),
      checks: {
        database: { status: 'error', message: 'Health check failed' },
        s3: { status: 'error', message: 'Health check failed' },
        openrouterApi: { status: 'ok', message: 'Not checked' },
      },
    });
  }
});

export default router;
