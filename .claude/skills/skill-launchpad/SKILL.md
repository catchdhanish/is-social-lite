---
name: deployer-launchpad
description: |
  Build and deploy containerized applications to Kubernetes via Launchpad.
  Use this skill when: (1) User wants to deploy an application to Kubernetes,
  (2) User mentions "launchpad", "deploy", "build container", or "K8s deployment",
  (3) User has a GitHub repository they want to deploy, (4) User has local code
  to deploy, (5) User needs help troubleshooting a failed build or deployment.
---

# Launchpad Deployment Skill

Build container images and deploy applications to Kubernetes with automatic scaling, SSL, and monitoring.

## Quick Reference

### Deployment Methods

Launchpad supports **three deployment methods**:

| Method | Best For | Build Location | Source |
|--------|----------|----------------|--------|
| **GitHub** | Public/private repos | Remote (Launchpad) | GitHub URL |
| **Upload** | Local code, no Git | Remote (Launchpad) | Zip upload to S3 |
| **Local Build** | Custom Dockerfiles, local testing | Local (your machine) | Local Docker build |

### Method 1: GitHub Deployment Flow (Default)

```
GitHub Repository
       │
       ▼
┌─────────────────┐
│  1. DETECT      │  Auto-detect framework, task runner, build commands
│     Project     │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  2. BUILD       │  Build container image using Railpack or custom Dockerfile
│     Image       │  Supports: mise, turbo, nx, make, just task runners
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  3. CONFIGURE   │  Set environment variables, shared resources (RDS, Redis)
│     Deploy      │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  4. DEPLOY      │  Deploy to Kubernetes with Ingress, SSL, auto-cleanup
│     to K8s      │
└─────────────────┘
```

### Method 2: Code Upload Flow

```
Local Code
    │
    ▼
┌─────────────────┐
│  1. REQUEST     │  Get pre-signed S3 URL for upload
│     Upload      │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  2. ZIP &       │  Create zip of your code (excluding node_modules, .git)
│     UPLOAD      │  Upload to pre-signed S3 URL
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  3. COMPLETE    │  Trigger remote build from uploaded source
│     Upload      │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  4. CONFIGURE   │  Set environment variables, shared resources
│     & DEPLOY    │
└─────────────────┘
```

### Method 3: Local Docker Build Flow

```
Local Code + Dockerfile
         │
         ▼
┌─────────────────┐
│  1. REQUEST     │  Get ECR credentials and image tag
│     Credentials │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  2. BUILD       │  docker build -t <image> --platform linux/arm64 .
│     Locally     │  (Launchpad K8s runs on ARM64 nodes)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  3. PUSH        │  docker login && docker push <image>
│     to ECR      │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  4. CONFIRM     │  Register build with Launchpad
│     & DEPLOY    │
└─────────────────┘
```

### Supported Frameworks

| Framework | Detection | Build Command |
|-----------|-----------|---------------|
| Next.js | `next` in dependencies | `npm run build` |
| Vite | `vite.config.*` | `vite build` |
| Astro | `astro` in dependencies | `astro build` |
| Express | `express` in dependencies | (none required) |
| NestJS | `@nestjs/core` in dependencies | `nest build` |
| Custom | Dockerfile present | Uses Dockerfile |

### Supported Task Runners

| Runner | Config File | Build Command |
|--------|-------------|---------------|
| mise | `mise.toml`, `.mise.toml` | `mise run build` |
| turbo | `turbo.json` | `npx turbo build` |
| nx | `nx.json` | `npx nx run-many --target=build` |
| make | `Makefile` | `make build` |
| just | `justfile` | `just build` |

---

## Guided Deployment Wizard

Follow this step-by-step process for deploying any application.

### Step 1: Gather Project Information

Ask the user for:

1. **GitHub Repository URL** (required)
   - Example: `https://github.com/org/repo`

2. **Branch** (optional, defaults to main/master)
   - Example: `main`, `develop`, `feature/xyz`

3. **Root Directory** (optional, for monorepos)
   - Example: `apps/web`, `packages/api`

### Step 2: Detect Project (MCP Required)

Use the `launchpad_detect_project` tool to analyze the repository:

```
Use launchpad_detect_project with:
  - github_url: the repository URL
  - branch: (optional) specific branch
  - root_directory: (optional) path in monorepo
```

**Review the detection results:**

| Result | Action |
|--------|--------|
| Framework detected | Proceed with build |
| Task runner detected | Confirm build command |
| Warnings present | Address before building |
| No build command found | Ask user for custom command |

### Step 3: Build the Container (MCP Required)

Start the build using `launchpad_build`:

```
Use launchpad_build with:
  - github_url: the repository URL
  - branch: (optional)
  - root_directory: (optional)
  - custom_build_command: (if needed)
  - custom_install_command: (if needed)
  - custom_start_command: (if needed)
```

**Wait for build to complete:**

- Use `launchpad_status` to check progress
- Use `launchpad_logs` to view build output
- Build typically takes 2-10 minutes

### Step 4: Configure Environment Variables (Smart Detection)

**IMPORTANT**: Before asking the user about environment variables, analyze them intelligently!

#### 4a. Parse and Analyze .env Files (Recommended)

If the project has `.env.example` or `.env` files:

```
1. Read .env.example content (defines required keys)
2. Read .env content if exists (provides actual values)
3. Use launchpad_parse_env_files to parse them
4. YOU (Claude) analyze and classify each variable intelligently
```

**Classification Guide:**

| Pattern | Type | Configuration |
|---------|------|---------------|
| `DATABASE_URL`, `POSTGRES_URL` | Database | `use_shared_rds: true, rds_component: "url"` |
| `DB_HOST`, `DATABASE_HOST` | Database | `use_shared_rds: true, rds_component: "host"` |
| `DB_PORT` | Database | `use_shared_rds: true, rds_component: "port"` |
| `DB_USER`, `DB_USERNAME` | Database | `use_shared_rds: true, rds_component: "username"` |
| `DB_PASSWORD` | Database | `use_shared_rds: true, rds_component: "password"` |
| `DB_NAME`, `DATABASE_NAME` | Database | `use_shared_rds: true, rds_component: "database"` |
| `REDIS_URL` | Redis | `use_shared_redis: true, redis_component: "url"` |
| `REDIS_HOST` | Redis | `use_shared_redis: true, redis_component: "host"` |
| `REDIS_PORT` | Redis | `use_shared_redis: true, redis_component: "port"` |
| `S3_BUCKET`, `BUCKET_URL`, `STORAGE_*` | Storage | `use_shared_bucket: true` |
| `PUBLIC_URL`, `APP_URL`, `SITE_URL` | Public URL | `use_public_url: true` |
| Everything else | Custom | `value: "<from .env or ask user>"` |

**Use your intelligence!** The patterns above are just hints. Consider context:
- `OPENAI_API_KEY` is clearly an API key, not database-related
- `SESSION_SECRET` is a secret, not a database password
- `CACHE_DRIVER=redis` suggests Redis usage even without `REDIS_*` vars

**After analysis, ask the user for consent:**

If database-related vars detected:
> "I found database configuration variables (DATABASE_URL, DB_HOST, etc.). Would you like to use Launchpad's shared PostgreSQL database?"

If Redis-related vars detected:
> "I found Redis configuration variables. Would you like Launchpad to deploy a Redis instance with your app?"

If bucket/S3-related vars detected:
> "I found storage configuration variables. Would you like to use Launchpad's shared S3 bucket?"

#### 4b. Manual Configuration (Fallback)

If no .env files exist, ask the user about environment variables:

**Database (Shared RDS)**

"Does your application need a database?"

If yes:
- `DATABASE_URL`: Full connection URL with schema
- Or individual components: `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`

**Redis (Shared Redis)**

"Does your application need Redis?"

If yes:
- `REDIS_HOST`: Redis service hostname
- `REDIS_PORT`: Redis port (default 6379)

**File Storage (Shared S3)**

"Does your application need file storage (S3)?"

If yes:
- `BUCKET_URL`: S3 bucket URL

**Public URL**

"Does your application need to know its public URL?"

If yes:
- `PUBLIC_URL` or `APP_URL`: The deployed application's HTTPS URL

**Custom Environment Variables**

"Do you have any other environment variables to configure?"

Collect key-value pairs from the user.

### Step 5: Preview Deployment (Recommended)

Use `launchpad_preview` for a dry-run:

```
Use launchpad_preview with:
  - build_id: from step 3
  - env_vars: configured environment variables
  - container_port: (default 3000)
```

**Review the preview:**

- Verify namespace and domain look correct
- Check environment variables summary
- Note any warnings

**Ask user to confirm:** "Does this deployment configuration look correct?"

### Step 6: Deploy (MCP Required)

Once confirmed, deploy using `launchpad_deploy`:

```
Use launchpad_deploy with:
  - build_id: from step 3
  - env_vars: configured environment variables
  - container_port: (default 3000)
  - auto_cleanup: true (auto-delete after 7 days)
  - migration_command: (if database migrations needed)
  - seed_command: (if database seeding needed)
```

**Monitor deployment:**

- Use `launchpad_status` to track progress
- Deployment typically takes 1-3 minutes

### Step 7: Verify and Share

Once deployed:

1. Share the deployment URL with the user
2. Suggest they verify the application is working
3. Mention the auto-cleanup timeline (7 days by default)

---

## Quick Deploy from Context

When the user mentions deploying and you can detect they're in a Git repository:

### 1. Auto-detect Current Project

Check for `.git` directory and `package.json` to determine:
- Is this a deployable project?
- What's the GitHub remote URL?
- What branch are we on?

### 2. Suggest Deployment

If project is detected:

"I notice you're in a Git repository for `{repo-name}`. Would you like me to deploy it to Launchpad?

Detected:
- Repository: {github-url}
- Branch: {current-branch}
- Framework: {detected-framework}

I can build and deploy this with default settings, or we can customize the configuration."

### 3. One-Command Deploy

If user confirms with defaults:

```
1. launchpad_build with github_url and branch
2. Wait for build success
3. launchpad_deploy with build_id and default settings
4. Return deployment URL
```

---

## Code Upload Workflow

Use this workflow when the user has local code that isn't in a GitHub repository, or when they want to deploy code that differs from what's in Git.

### When to Use Upload

- User says "deploy my local code" or "deploy this folder"
- Code isn't pushed to GitHub yet
- User wants to test local changes before committing
- Private code that can't be accessed via GitHub

### Step 1: Request Upload URL (MCP Required)

Use the `launchpad_upload_request` tool:

```
Use launchpad_upload_request with:
  - project_name: (optional) Name for the project, auto-generated if not provided
```

**Response includes:**
- `uploadUrl`: Pre-signed S3 URL (valid for 1 hour)
- `uploadId`: ID to use when completing the upload
- `projectName`: The project name to use
- `maxSize`: Maximum upload size in bytes (100MB default)

### Step 2: Create and Upload Zip

Help the user create a zip of their code:

```bash
# Create zip excluding unnecessary files
cd /path/to/project
zip -r project.zip . \
  -x "node_modules/*" \
  -x ".git/*" \
  -x "*.log" \
  -x ".env.local" \
  -x "dist/*" \
  -x ".next/*"
```

Then upload to the pre-signed URL:

```bash
# Upload using curl
curl -X PUT \
  -H "Content-Type: application/zip" \
  --data-binary @project.zip \
  "<uploadUrl>"
```

**Important exclusions:**
- `node_modules/` - Dependencies will be installed during build
- `.git/` - Not needed for build
- `.env.local` - Contains secrets
- `dist/`, `.next/`, `build/` - Build artifacts

### Step 3: Complete Upload and Build (MCP Required)

Use the `launchpad_upload_complete` tool:

```
Use launchpad_upload_complete with:
  - upload_id: from step 1
  - root_directory: (optional) subdirectory in zip to build from
  - custom_build_command: (optional) e.g., "mise run build"
  - custom_install_command: (optional) e.g., "bun install"
  - custom_start_command: (optional) e.g., "bun run start"
```

This triggers a remote build using the uploaded source code.

### Step 4: Continue with Deploy

Once the build completes, continue with the standard deployment flow:
- Configure environment variables
- Deploy to Kubernetes
- Get the deployment URL

---

## Local Docker Build Workflow

Use this workflow when the user wants to build their Docker image locally. This is useful for:
- Custom/complex Dockerfiles that Railpack can't handle
- Testing the exact image before deploying
- Faster iteration when making Dockerfile changes

**Important**: Launchpad K8s runs on ARM64 nodes. All images must be built for `linux/arm64`.

### When to Use Local Build

- User says "build locally" or "use my Dockerfile"
- User has a complex multi-stage Dockerfile
- User wants to verify the image works before deploying
- Build requires local-only resources (private npm registry, etc.)

### Step 1: Request ECR Credentials (MCP Required)

Use the `launchpad_local_build_request` tool:

```
Use launchpad_local_build_request with:
  - project_name: Name for the project (required)
  - image_tag: (optional) Custom tag, defaults to timestamp
```

**Response includes:**
- `fullImageRef`: Complete image reference to use
- `dockerLoginCommand`: Ready-to-run docker login command
- `dockerBuildCommand`: Ready-to-run docker build command (always targets `linux/arm64`)
- `dockerPushCommand`: Ready-to-run docker push command
- `credentials.expiresAt`: When credentials expire (12 hours)

### Step 2: Build Image Locally

Run the provided build command (or customize as needed):

```bash
# Login to ECR
docker login -u AWS -p <password> <registry>

# Build the image (MUST use linux/arm64 for Launchpad K8s)
docker build \
  -t <fullImageRef> \
  --platform linux/arm64 \
  .

# Push to ECR
docker push <fullImageRef>
```

**Tips for local builds:**
- Always use `--platform linux/arm64` (Launchpad K8s runs on ARM64 nodes)
- Test the image locally first: `docker run -p 3000:3000 <image>`
- Check image size: `docker images | grep <repo>`

### Step 3: Confirm Push (MCP Required)

After successfully pushing the image, confirm with Launchpad:

```
Use launchpad_local_build_confirm with:
  - push_token_id: from step 1
  - working_dir: (optional) Working directory in the image, e.g., "/app"
  - detected_framework: (optional) Framework name, e.g., "nextjs"
```

**Response includes:**
- `buildId`: The build ID to use for deployment
- `image`: The confirmed image reference
- `status`: Should be "success"

### Step 4: Continue with Deploy

Use the returned `buildId` with the standard deployment flow:
- Configure environment variables
- Deploy to Kubernetes
- Get the deployment URL

### Local Build Example

User: "I want to deploy my app but build it locally with my Dockerfile"

```
1. launchpad_local_build_request(project_name="my-api")
   → Returns credentials and commands

2. User runs:
   docker login -u AWS -p <pass> 123456789.dkr.ecr.us-east-1.amazonaws.com
   docker build -t 123456789.dkr.ecr.us-east-1.amazonaws.com/my-api:20240115-abc123 --platform linux/arm64 .
   docker push 123456789.dkr.ecr.us-east-1.amazonaws.com/my-api:20240115-abc123

3. launchpad_local_build_confirm(push_token_id="tok_xyz", working_dir="/app")
   → Build ID: build_abc123

4. launchpad_deploy(build_id="build_abc123", env_vars=[...])
   → Deployment URL: https://my-api-abc123.launchpad.lottiefiles.com
```

---

## Troubleshooting Assistant

### When Build Fails

1. **Get the logs:**
   ```
   Use launchpad_logs with build_id
   ```

2. **Analyze the error:**
   ```
   Use launchpad_troubleshoot with build_id
   ```

3. **Common fixes:**

| Error | Cause | Fix |
|-------|-------|-----|
| `python not found` | Alpine Linux missing Python | Builder uses debian images for mise |
| `npm ERR! 404` | Package not found | Check package name and registry |
| `ENOMEM` | Out of memory | Reduce concurrency or split build |
| `tsdown not found` | Missing build tool | Ensure devDependencies installed |
| `permission denied` | File permission issue | Check repository permissions |
| `timeout` | Build too slow | Optimize build or increase timeout |

4. **Suggest retry with fixes:**
   - If custom build command needed, suggest what to use
   - If missing dependency, suggest adding it
   - If configuration issue, suggest fix

### When Deployment Fails

1. **Check deployment logs:**
   ```
   Use launchpad_deployment_logs with deployment_id
   ```

2. **Check pod logs (if deployed):**
   ```
   Use launchpad_application_logs with namespace and deployment_name
   ```

3. **Common deployment issues:**

| Issue | Cause | Fix |
|-------|-------|-----|
| Pod CrashLoopBackOff | Application crashes on start | Check application logs |
| ImagePullBackOff | Can't pull container image | Verify image exists in registry |
| Pending | Insufficient resources | Wait or contact admin |
| Missing env var | Required config not set | Add missing environment variable |

---

## MCP Tools Reference

### Build Tools (GitHub Source)

| Tool | Auth | Description |
|------|------|-------------|
| `launchpad_detect_project` | Yes | Detect framework, task runner, build commands |
| `launchpad_build` | Yes | Start container build from GitHub |
| `launchpad_build_status` | Yes | Check build status |
| `launchpad_build_logs` | Yes | Get build logs |

### Upload Tools (Local Code Upload)

| Tool | Auth | Description |
|------|------|-------------|
| `launchpad_upload_request` | Yes | Get pre-signed S3 URL for code upload |
| `launchpad_upload_complete` | Yes | Complete upload and trigger remote build |

### Local Build Tools (Docker Build Locally)

| Tool | Auth | Description |
|------|------|-------------|
| `launchpad_local_build_request` | Yes | Get ECR credentials and image tag |
| `launchpad_local_build_confirm` | Yes | Confirm image push and register build |

### Environment Detection Tools

| Tool | Auth | Description |
|------|------|-------------|
| `launchpad_detect_env_vars` | No | Parse .env files and classify variables (DB, Redis, S3, URL) |

### Deploy Tools

| Tool | Auth | Description |
|------|------|-------------|
| `launchpad_preview` | Yes | Dry-run deployment preview |
| `launchpad_deploy` | Yes | Deploy to Kubernetes |
| `launchpad_deploy_status` | Yes | Check deployment status |
| `launchpad_deploy_logs` | Yes | Get deployment logs |

### Management Tools

| Tool | Auth | Description |
|------|------|-------------|
| `launchpad_list` | Yes | List builds and deployments |
| `launchpad_delete` | Yes | Delete a deployment |
| `launchpad_application_logs` | Yes | Get running pod logs |

### Troubleshooting Tools

| Tool | Auth | Description |
|------|------|-------------|
| `launchpad_troubleshoot` | Yes | Analyze failed build/deployment |

---

## Environment Variables Guide

### Shared RDS (PostgreSQL)

Configure database connection:

```json
{
  "key": "DATABASE_URL",
  "useSharedRDS": true,
  "rdsComponent": "url"
}
```

Available components:
- `url`: Full connection URL with schema
- `host`: Database hostname
- `port`: Database port
- `username`: Database username
- `password`: Database password
- `database`: Database name

### Shared Redis

Configure Redis connection:

```json
{
  "key": "REDIS_HOST",
  "useSharedRedis": true,
  "redisComponent": "host"
}
```

Available components:
- `host`: Redis hostname (e.g., `redis-service`)
- `port`: Redis port (default `6379`)

### Shared S3 Bucket

Configure S3 bucket access:

```json
{
  "key": "BUCKET_URL",
  "useSharedBucket": true
}
```

Note: Uses IRSA for authentication - no AWS credentials needed.

### Public URL

Get the deployment's public URL:

```json
{
  "key": "PUBLIC_URL",
  "usePublicUrl": true
}
```

### Custom Variables

Plain key-value pairs:

```json
{
  "key": "API_KEY",
  "value": "your-api-key-here"
}
```

---

## Best Practices

### For Faster Builds

1. Use a `.dockerignore` file to exclude unnecessary files
2. Keep `node_modules` out of the build context
3. Use multi-stage Dockerfiles for smaller images
4. Cache dependencies by copying `package.json` first

### For Reliable Deployments

1. Set a health check endpoint (`/health` or `/healthz`)
2. Handle SIGTERM for graceful shutdown
3. Use environment variables for all configuration
4. Log to stdout/stderr (not files)

### For Database Migrations

1. Run migrations in init containers (automatically handled)
2. Keep migrations idempotent (can run multiple times)
3. Test migrations locally before deploying

### For Security

1. Never hardcode secrets in code
2. Use environment variables for sensitive data
3. Don't commit `.env` files to Git
4. Use shared resources instead of self-managed credentials

---

## Workflow Examples

### Example 1: Simple Next.js App

User: "Deploy my Next.js app from github.com/myorg/nextjs-app"

```
1. launchpad_detect_project(github_url="https://github.com/myorg/nextjs-app")
   → Detected: Next.js, npm, no task runner

2. launchpad_build(github_url="https://github.com/myorg/nextjs-app")
   → Build ID: abc123, Status: building

3. (wait for build) launchpad_build_status(build_id="abc123")
   → Status: success, Image: ghcr.io/myorg/nextjs-app:v1

4. launchpad_deploy(build_id="abc123", env_vars=[...])
   → Deployment ID: xyz789, URL: https://nextjs-app-abc123.launchpad.lottiefiles.com
```

### Example 2: Monorepo with mise

User: "Deploy the docs app from our monorepo, it uses mise for builds"

```
1. launchpad_detect_project(
     github_url="https://github.com/myorg/monorepo",
     root_directory="apps/docs"
   )
   → Detected: mise task runner, build command: mise run build

2. launchpad_build(
     github_url="https://github.com/myorg/monorepo",
     root_directory="apps/docs"
   )
   → Uses generated Dockerfile with mise support

3. (continue with deploy...)
```

### Example 3: App with Database

User: "Deploy my app with a PostgreSQL database"

```
1. Build the app (as above)

2. Configure env vars:
   env_vars = [
     { key: "DATABASE_URL", useSharedRDS: true, rdsComponent: "url" },
     { key: "NODE_ENV", value: "production" }
   ]

3. Deploy with migration:
   launchpad_deploy(
     build_id="abc123",
     env_vars=env_vars,
     migration_command="npx prisma migrate deploy",
     uses_shared_rds=true
   )
```

### Example 4: Upload Local Code

User: "Deploy my local project, it's not on GitHub yet"

```
1. launchpad_upload_request(project_name="my-local-app")
   → uploadId: "up_abc123"
   → uploadUrl: "https://s3.amazonaws.com/bucket/uploads/..."

2. Help user create and upload zip:
   cd /path/to/project
   zip -r project.zip . -x "node_modules/*" -x ".git/*"
   curl -X PUT -H "Content-Type: application/zip" --data-binary @project.zip "<uploadUrl>"

3. launchpad_upload_complete(upload_id="up_abc123")
   → Build ID: build_xyz789, Status: building

4. (wait for build) launchpad_build_status(build_id="build_xyz789")
   → Status: success, Image: 123456789.dkr.ecr.us-east-1.amazonaws.com/my-local-app:up-abc123

5. launchpad_deploy(build_id="build_xyz789", env_vars=[...])
   → Deployment URL: https://my-local-app-xyz789.launchpad.lottiefiles.com
```

### Example 5: Local Docker Build

User: "Build my app locally with Docker, I have a custom Dockerfile"

```
1. launchpad_local_build_request(project_name="custom-api")
   → pushTokenId: "tok_def456"
   → fullImageRef: "123456789.dkr.ecr.us-east-1.amazonaws.com/custom-api:20240115-def456"
   → dockerLoginCommand: "docker login -u AWS -p <password> 123456789.dkr.ecr.us-east-1.amazonaws.com"
   → dockerBuildCommand: "docker build -t <fullImageRef> --platform linux/arm64 ."
   → dockerPushCommand: "docker push <fullImageRef>"

2. User runs locally:
   # Login to ECR
   docker login -u AWS -p eyJwYXl... 123456789.dkr.ecr.us-east-1.amazonaws.com

   # Build image (must be arm64 for Launchpad K8s)
   docker build -t 123456789.dkr.ecr.us-east-1.amazonaws.com/custom-api:20240115-def456 \
     --platform linux/arm64 .

   # Push to ECR
   docker push 123456789.dkr.ecr.us-east-1.amazonaws.com/custom-api:20240115-def456

3. launchpad_local_build_confirm(push_token_id="tok_def456", working_dir="/app")
   → Build ID: build_local123, Status: success

4. launchpad_deploy(build_id="build_local123", env_vars=[...])
   → Deployment URL: https://custom-api-local123.launchpad.lottiefiles.com
```

### Example 6: Auto-Detect Env Vars Before Deploy

User: "Deploy my app" (in a project with .env.example and .env files)

```
1. Read the .env files:
   - Read .env.example content
   - Read .env content (if exists)

2. launchpad_detect_env_vars(
     env_example_content="DATABASE_URL=\nREDIS_HOST=\nAPI_KEY=\nPUBLIC_URL=",
     env_content="API_KEY=secret123"
   )
   → Detected: 1 RDS var, 1 Redis var, 1 custom var, 1 public URL var
   → Warnings: DATABASE_URL has no value, REDIS_HOST has no value

3. Ask user for consent:
   "I detected database and Redis variables. Would you like to use
    Launchpad's shared resources for these?"

   User: "Yes, use shared database and Redis"

4. Configure env_vars with shared resources:
   env_vars = [
     { key: "DATABASE_URL", use_shared_rds: true, rds_component: "url" },
     { key: "REDIS_HOST", use_shared_redis: true, redis_component: "host" },
     { key: "API_KEY", value: "secret123" },
     { key: "PUBLIC_URL", use_public_url: true }
   ]

5. launchpad_deploy(
     build_id="abc123",
     env_vars=env_vars,
     uses_shared_rds=true,
     uses_shared_redis=true
   )
   → Deployment URL with all env vars configured!
```

### Example 7: Choosing the Right Method

User: "I want to deploy my application"

**Decision tree:**

1. Is the code in a GitHub repository?
   - **Yes** → Use GitHub workflow (default)
   - **No** → Continue to question 2

2. Do you have a custom Dockerfile and Docker installed?
   - **Yes** → Use Local Build workflow
   - **No** → Use Upload workflow

3. Do you need to test the exact image locally first?
   - **Yes** → Use Local Build workflow
   - **No** → Use GitHub or Upload workflow

**Quick comparison:**

| Scenario | Recommended Method |
|----------|-------------------|
| Standard deployment from GitHub | GitHub workflow |
| Code not yet pushed to GitHub | Upload workflow |
| Complex custom Dockerfile | Local Build workflow |
| Testing image before deployment | Local Build workflow |
| Fastest iteration during development | Upload workflow |
| CI/CD integration | GitHub workflow |

---

## History Management

The Launchpad web UI provides comprehensive management of projects, builds, and deployments through the History page.

### Project Management

**Viewing Projects:**
- Projects are grouped by GitHub repository or project name
- Each project shows latest build status, active deployment count, and last activity
- Projects with active deployments display a direct URL link

**Archiving Projects:**
- Projects with no active deployments can be archived (soft delete)
- Archived projects are hidden from the main list but preserved for audit
- Use when a project is no longer needed but history should be kept

### Build Management

**Viewing Builds:**
- Builds show status (success/failed/building), duration, branch, and timestamp
- Toggle "Show All Builds" to include failed/pending builds
- Expand builds to see associated deployments

**Build Data Deletion:**
- Delete build-related data while preserving the main build record
- Deletes: logs, deployments, deployment logs, env vars, resource actions
- Preserves: main build record for audit trail
- Only available when no active deployments exist

### Deployment Management

**Redeployment:**
- Click redeploy on a deployment to create a new deployment from the same build
- Environment variables are automatically fetched from the previous deployment
- Shared resource configurations (RDS, Redis, S3) are preserved

**Application Logs:**
- View runtime logs from running pods
- Fetches logs from all pods matching the deployment selector
- Useful for debugging application issues

**Environment Variables:**
- View environment variables for a deployment (owner-only access)
- Shows which variables use shared resources (RDS, Redis, S3, URL)
- Sensitive values are masked for non-owners

### Example: Redeploy with Previous Config

User: "I need to redeploy my app with the same settings"

```
1. Navigate to History page in Deployer UI
2. Find the project and expand it
3. Find the build with the deployment you want to replicate
4. Click the redeploy button (RotateCcw icon) on the deployment
5. Review the pre-populated environment variables
6. Click Deploy
```

### Example: View Application Logs

User: "My deployment is failing, how do I see the logs?"

```
1. Navigate to History page in Deployer UI
2. Find the project and expand it
3. Find the active deployment
4. Click the Activity icon to view application logs
5. Logs from all pods are displayed with pod names
```

### Example: Clean Up Old Build Data

User: "I want to clean up old build data but keep the audit record"

```
1. Navigate to History page in Deployer UI
2. Find the project and expand it
3. Find the build with no active deployments
4. Click the trash icon to delete build data
5. Confirm deletion - main build record is preserved
```
