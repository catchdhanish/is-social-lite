# Environment Variables Guide

This guide covers how to configure environment variables for Launchpad deployments.

## Types of Environment Variables

### 1. Custom Variables

Plain key-value pairs for application configuration:

```json
{
  "key": "NODE_ENV",
  "value": "production"
}
```

Use for:
- Application settings
- API keys
- Feature flags
- Any custom configuration

### 2. Shared RDS (PostgreSQL)

Connect to the shared PostgreSQL database:

```json
{
  "key": "DATABASE_URL",
  "useSharedRDS": true,
  "rdsComponent": "url"
}
```

#### Available Components

| Component | Description | Example Value |
|-----------|-------------|---------------|
| `url` | Full connection URL with schema | `postgres://user:pass@host:5432/db?schema=lp-abc123` |
| `host` | Database hostname | `launchpad-shared.xxxxx.us-east-1.rds.amazonaws.com` |
| `port` | Database port | `5432` |
| `username` | Database username | `launchpad_user` |
| `password` | Database password | `xxxxxxxxxxxxx` |
| `database` | Database name | `launchpad` |

#### Schema Isolation

Each deployment gets its own PostgreSQL schema for data isolation:
- Schema name: Same as namespace (e.g., `lp-abc123`)
- Automatically included in the `url` component
- For Prisma: Use `?schema=` parameter
- For other ORMs: Set `search_path` to the schema name

#### Example: Prisma Configuration

```json
[
  { "key": "DATABASE_URL", "useSharedRDS": true, "rdsComponent": "url" }
]
```

```prisma
// schema.prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}
```

#### Example: TypeORM Configuration

```json
[
  { "key": "DB_HOST", "useSharedRDS": true, "rdsComponent": "host" },
  { "key": "DB_PORT", "useSharedRDS": true, "rdsComponent": "port" },
  { "key": "DB_USERNAME", "useSharedRDS": true, "rdsComponent": "username" },
  { "key": "DB_PASSWORD", "useSharedRDS": true, "rdsComponent": "password" },
  { "key": "DB_DATABASE", "useSharedRDS": true, "rdsComponent": "database" }
]
```

### 3. Shared Redis

Connect to an in-namespace Redis deployment:

```json
{
  "key": "REDIS_HOST",
  "useSharedRedis": true,
  "redisComponent": "host"
}
```

#### Available Components

| Component | Description | Example Value |
|-----------|-------------|---------------|
| `host` | Redis service hostname | `redis-service` |
| `port` | Redis port | `6379` |

#### How It Works

When you enable shared Redis:
1. A Redis deployment is created in your namespace
2. A ClusterIP service is created at `redis-service:6379`
3. Your app connects to `redis-service` (no external network needed)

#### Example: Redis Configuration

```json
[
  { "key": "REDIS_HOST", "useSharedRedis": true, "redisComponent": "host" },
  { "key": "REDIS_PORT", "useSharedRedis": true, "redisComponent": "port" }
]
```

```typescript
// app.ts
const redis = new Redis({
  host: process.env.REDIS_HOST, // redis-service
  port: parseInt(process.env.REDIS_PORT), // 6379
});
```

### 4. Shared S3 Bucket

Access the shared S3 bucket:

```json
{
  "key": "BUCKET_URL",
  "useSharedBucket": true
}
```

#### How It Works

- Uses IRSA (IAM Roles for Service Accounts) for authentication
- No AWS credentials needed in your code
- AWS SDK automatically discovers credentials from pod metadata
- All deployments share the same bucket

#### Example: S3 Usage

```json
[
  { "key": "S3_BUCKET", "useSharedBucket": true }
]
```

```typescript
// app.ts
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

// No credentials needed - IRSA provides them automatically
const s3 = new S3Client({ region: 'us-east-1' });

await s3.send(new PutObjectCommand({
  Bucket: process.env.S3_BUCKET,
  Key: 'my-file.txt',
  Body: 'Hello World',
}));
```

**Warning**: Never use hardcoded AWS credentials (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`). IRSA handles authentication automatically.

### 5. Public URL

Get the deployment's public URL:

```json
{
  "key": "PUBLIC_URL",
  "usePublicUrl": true
}
```

#### Example Value

`https://myapp-abc123.launchpad.lottiefiles.com`

#### Use Cases

- Generating absolute URLs for emails
- Setting CORS origins
- Configuring OAuth redirect URLs
- Frontend API base URL

## Common Patterns

### Full Stack Application

```json
[
  { "key": "NODE_ENV", "value": "production" },
  { "key": "DATABASE_URL", "useSharedRDS": true, "rdsComponent": "url" },
  { "key": "REDIS_HOST", "useSharedRedis": true, "redisComponent": "host" },
  { "key": "REDIS_PORT", "useSharedRedis": true, "redisComponent": "port" },
  { "key": "APP_URL", "usePublicUrl": true },
  { "key": "SESSION_SECRET", "value": "your-session-secret" }
]
```

### API with Database

```json
[
  { "key": "NODE_ENV", "value": "production" },
  { "key": "DATABASE_URL", "useSharedRDS": true, "rdsComponent": "url" },
  { "key": "JWT_SECRET", "value": "your-jwt-secret" },
  { "key": "API_RATE_LIMIT", "value": "100" }
]
```

### Static Site with API

```json
[
  { "key": "NODE_ENV", "value": "production" },
  { "key": "API_BASE_URL", "value": "https://api.example.com" },
  { "key": "PUBLIC_URL", "usePublicUrl": true }
]
```

## Database Migrations

When using shared RDS, you can run migrations automatically during deployment:

```
launchpad_deploy(
  build_id="abc123",
  env_vars=[...],
  migration_command="npx prisma migrate deploy",
  uses_shared_rds=true
)
```

### How Migrations Work

1. An init container runs before your main application starts
2. The init container has access to all environment variables
3. The migration command runs in the working directory detected from your build
4. If migration fails, the deployment fails (preventing broken deployments)

### Common Migration Commands

| ORM | Migration Command |
|-----|-------------------|
| Prisma | `npx prisma migrate deploy` |
| TypeORM | `npx typeorm migration:run` |
| Sequelize | `npx sequelize-cli db:migrate` |
| Knex | `npx knex migrate:latest` |
| Drizzle | `npx drizzle-kit migrate` |

## Database Seeding

You can also run seeding after migrations:

```
launchpad_deploy(
  build_id="abc123",
  env_vars=[...],
  migration_command="npx prisma migrate deploy",
  seed_command="npx prisma db seed",
  uses_shared_rds=true
)
```

**Note**: Seed command runs after migration command succeeds.

## Security Best Practices

### Do

- Use environment variables for all secrets
- Use shared resources instead of external credentials
- Mark sensitive variables appropriately
- Use strong random values for secrets

### Don't

- Hardcode secrets in code
- Commit `.env` files to Git
- Use the same secrets across environments
- Share API keys between deployments
- Use AWS credentials directly (use IRSA instead)

## Troubleshooting

### "Missing required shared resource environment variables"

This error occurs when shared resource flags are set but the backend doesn't have the required environment variables configured.

**Solution**: Contact your Launchpad administrator to ensure `LAUNCHPAD_SHARED_RDS_URL`, etc. are configured.

### Database connection timeout

Common causes:
- Wrong RDS component used
- Network policy blocking connection
- Invalid credentials

**Solution**:
1. Verify you're using the correct `rdsComponent`
2. Check deployment logs for specific error
3. Try using the full `url` component instead of individual parts

### Redis connection refused

Common causes:
- Redis not yet deployed
- Wrong port specified

**Solution**:
1. Ensure `usesSharedRedis: true` is set in at least one env var
2. Wait for Redis deployment to complete
3. Verify using `redis-service` as hostname (not `localhost`)
