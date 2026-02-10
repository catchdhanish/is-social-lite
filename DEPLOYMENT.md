# Deployment Guide - Launchpad

This guide covers deploying the Instagram Story Generator to Kubernetes using Launchpad.

## Prerequisites

Before deploying, ensure you have:

1. **GitHub Repository**
   - Your code pushed to a GitHub repository
   - Repository must be accessible by Launchpad

2. **Launchpad Access**
   - Access to your organization's Launchpad instance
   - Permissions to create and deploy applications

3. **API Keys**
   - **OpenRouter API Key**: Get from [OpenRouter Keys](https://openrouter.ai/keys)
   - OpenRouter provides unified access to Claude Vision and other AI models
   - **Note**: BUCKET_URL is automatically provided by Launchpad (shared S3 bucket)

4. **Domain (Optional)**
   - If using Cloudflare Zero Trust, have your domain ready
   - CDN domain for serving S3 assets (optional)

## Environment Variables

The following environment variables must be configured in Launchpad:

### Required Variables

| Variable | Description | Example | Notes |
|----------|-------------|---------|-------|
| `NODE_ENV` | Runtime environment | `production` | Must be set to `production` for deployments |
| `PORT` | Server port | `3000` | Must be `3000` (Launchpad default) |
| `OPENROUTER_API_KEY` | OpenRouter API key for AI features | `sk-or-v1-...` | Get from [openrouter.ai/keys](https://openrouter.ai/keys) |
| `BUCKET_URL` | S3 bucket URL for asset storage | `https://s3.amazonaws.com/bucket-name` | **Automatically provided by Launchpad** (shared S3 bucket) |

### Optional Variables

| Variable | Description | Example | Notes |
|----------|-------------|---------|-------|
| `PUBLIC_URL` | Public URL where app is hosted | `https://ig-stories.example.com` | Automatically set by Launchpad when deployed |

**Important Notes:**
- **BUCKET_URL is automatically provided** by Launchpad when you deploy. You do **NOT** need to configure this manually.
- **OPENROUTER_API_KEY is the only API key** you need to set manually in Launchpad configuration.
- OpenRouter provides unified access to Claude Vision and other AI models through a single API.

## Deployment Steps

### 1. Prepare Your Repository

Ensure your repository has all required files:

```bash
# Verify Dockerfile exists
ls -l Dockerfile

# Verify .dockerignore exists
ls -l .dockerignore

# Run pre-deployment checks
npm run typecheck
npm run lint
```

### 2. Push to GitHub

```bash
git add .
git commit -m "Prepare for deployment"
git push origin main
```

### 3. Deploy with Launchpad

#### Option A: Launchpad CLI

```bash
# Install Launchpad CLI (if not already installed)
# Follow your organization's CLI installation instructions

# Login to Launchpad
launchpad login

# Detect and configure application
launchpad detect

# This will analyze your repository and detect:
# - Node.js 20 application
# - Port 3000
# - Dockerfile configuration

# Build container image
launchpad build

# Configure environment variables
launchpad config:set NODE_ENV=production
launchpad config:set PORT=3000
launchpad config:set OPENROUTER_API_KEY=your_openrouter_api_key

# Note: BUCKET_URL is automatically provided by Launchpad
# Optional: Configure public URL (usually auto-set by Launchpad)
launchpad config:set PUBLIC_URL=https://ig-stories.example.com

# Deploy application
launchpad deploy
```

#### Option B: Launchpad Web Interface

1. **Navigate to Launchpad Dashboard**
   - Go to your Launchpad web interface
   - Click "New Application" or "Deploy Application"

2. **Connect GitHub Repository**
   - Select "GitHub" as source
   - Authorize Launchpad to access your repositories
   - Select the `is-social-lite` repository
   - Choose `main` branch

3. **Configure Build**
   - Launchpad should auto-detect Dockerfile
   - Build method: Docker
   - Dockerfile path: `./Dockerfile`
   - Context: `.` (root directory)

4. **Set Environment Variables**
   - Navigate to "Environment Variables" or "Configuration" tab
   - Add required variables:
     - `NODE_ENV=production`
     - `PORT=3000`
     - `OPENROUTER_API_KEY=your_key` (mark as "Secret")
   - **Note**: `BUCKET_URL` is automatically provided by Launchpad

5. **Configure Resources**
   - **Memory**: 512MB minimum, 1GB recommended
   - **CPU**: 0.5 cores minimum, 1 core recommended
   - **Replicas**: 1 for development, 2+ for production

6. **Deploy**
   - Click "Deploy" or "Create Application"
   - Monitor build logs for any errors
   - Wait for deployment to complete (typically 2-5 minutes)

### 4. Verify Deployment

Once deployed, verify the application is running:

```bash
# Get the application URL from Launchpad
# Then test the health check endpoint

curl https://your-app-url.launchpad.example.com/health

# Expected response:
# {
#   "status": "ok",
#   "timestamp": "2024-02-10T12:00:00.000Z"
# }
```

Or if using port-forwarding during initial setup:

```bash
# Port forward to local machine (Kubernetes)
kubectl port-forward service/is-social-lite 3000:3000

# Test health check
curl http://localhost:3000/health
```

### 5. Initialize Database

The SQLite database is automatically initialized on first startup. The application will:

1. Create `/app/data/app.db` file
2. Initialize schema with all tables
3. No manual database initialization needed

If you need to seed brand assets in production:

```bash
# Access the running pod
kubectl exec -it deployment/is-social-lite -- /bin/sh

# Run seed script
node dist/scripts/seed-db.js

# Exit pod
exit
```

## Cloudflare Zero Trust Configuration

To secure your application with Cloudflare Zero Trust:

### 1. Add Application to Cloudflare Zero Trust

1. **Navigate to Cloudflare Zero Trust Dashboard**
   - Go to [Cloudflare Zero Trust](https://one.dash.cloudflare.com/)
   - Select your account

2. **Create New Application**
   - Go to "Access" → "Applications"
   - Click "Add an application"
   - Select "Self-hosted"

3. **Configure Application**
   - **Application name**: Instagram Story Generator
   - **Session duration**: 24 hours (recommended)
   - **Application domain**: `ig-stories.yourdomain.com`
   - **Subdomain**: `ig-stories`
   - **Domain**: `yourdomain.com`

4. **Add Policies**
   - **Policy name**: LottieFiles Team Access
   - **Action**: Allow
   - **Rules**:
     - Include → Emails ending in → `@lottiefiles.com`
     - Or specific email addresses for external contractors

5. **Configure CORS (if needed)**
   - Under "Settings" → "CORS"
   - Allow credentials: Yes
   - Allowed origins: Your application domain
   - Allowed methods: `GET, POST, OPTIONS`

### 2. Configure DNS

1. **Add DNS Record**
   - In Cloudflare DNS, add a CNAME record:
   - **Type**: CNAME
   - **Name**: `ig-stories`
   - **Target**: Your Launchpad service URL
   - **Proxy status**: Proxied (orange cloud)

2. **Verify DNS**
   ```bash
   dig ig-stories.yourdomain.com
   # Should resolve to Cloudflare proxy IPs
   ```

### 3. Update Environment Variables

Update the `PUBLIC_URL` in Launchpad:

```bash
launchpad config:set PUBLIC_URL=https://ig-stories.yourdomain.com
```

Or via web interface:
- Go to application settings
- Update `PUBLIC_URL` environment variable
- Redeploy if necessary

## Monitoring and Logs

### View Application Logs

```bash
# Using kubectl
kubectl logs -f deployment/is-social-lite

# View logs from specific pod
kubectl get pods
kubectl logs -f <pod-name>

# Using Launchpad CLI
launchpad logs --follow
```

### Monitor Resource Usage

```bash
# Check pod status
kubectl get pods -l app=is-social-lite

# Check resource usage
kubectl top pod -l app=is-social-lite

# Using Launchpad dashboard
# Navigate to your application → Metrics tab
```

### Health Check Monitoring

The application exposes a health check endpoint at `/health`:

- **Liveness probe**: Kubernetes checks `/health` every 30 seconds
- **Readiness probe**: Kubernetes checks `/health` before routing traffic
- **Status codes**:
  - `200`: Application healthy
  - `503`: Application down or degraded

## Troubleshooting

### Common Deployment Issues

#### 1. Build Fails - Missing Dependencies

**Symptom**: Docker build fails with "Cannot find module" errors

**Solution**:
```bash
# Ensure package-lock.json is committed
git add package-lock.json
git commit -m "Add package-lock.json"
git push
```

#### 2. Application Crashes on Startup - Missing Environment Variables

**Symptom**: Pod crashes with "Missing required environment variable" error

**Solution**:
```bash
# Check logs for which variable is missing
kubectl logs <pod-name>

# Add missing environment variable
launchpad config:set VARIABLE_NAME=value

# Or via Launchpad web interface
```

**Validation**: The application validates all environment variables on startup and will fail fast with clear error messages.

#### 3. Health Check Failing

**Symptom**: Pod status shows "Unhealthy" or keeps restarting

**Solution**:
```bash
# Check health check endpoint directly
kubectl port-forward pod/<pod-name> 3000:3000
curl http://localhost:3000/health

# Check application logs for errors
kubectl logs <pod-name>

# Common causes:
# - Database file permissions (should be owned by node user)
# - AWS credentials invalid
# - Port mismatch (must be 3000)
```

#### 4. Cannot Upload Assets - S3 Permissions Error

**Symptom**: Frontend shows "Upload failed" with 500 error

**Solution**:
- Verify `BUCKET_URL` environment variable is set correctly
- **Note**: BUCKET_URL is automatically provided by Launchpad (shared S3 bucket)
- Check application logs for specific S3 error messages
- Contact Launchpad administrator if shared S3 bucket is not accessible

#### 5. AI Analysis Fails - API Key Invalid

**Symptom**: "AI analyzing asset..." hangs or fails with 502 error

**Solution**:
- Verify `OPENROUTER_API_KEY` is correct and active
- Check OpenRouter API key has sufficient credits/quota
- Get your API key from [openrouter.ai/keys](https://openrouter.ai/keys)
- Check OpenRouter dashboard for API usage and rate limits

#### 6. Database Locked Errors

**Symptom**: SQLite errors "database is locked"

**Solution**:
```bash
# Ensure WAL mode is enabled (should be automatic)
# Check database file permissions
kubectl exec -it pod/<pod-name> -- ls -la /app/data/

# Should show:
# -rw-r--r-- 1 node node app.db
# -rw-r--r-- 1 node node app.db-shm
# -rw-r--r-- 1 node node app.db-wal
```

**Note**: WAL mode is automatically enabled in the application for concurrent read support.

#### 7. CORS Errors in Browser

**Symptom**: Browser console shows CORS errors when uploading to S3

**Solution**:
- **Note**: The Launchpad shared S3 bucket should have CORS pre-configured
- If CORS errors persist, contact your Launchpad administrator
- Verify the `BUCKET_URL` is accessible from your browser
- Check application logs for S3-related error messages

#### 8. High Memory Usage

**Symptom**: Pod gets OOMKilled or runs out of memory

**Solution**:
- Increase memory limit in Kubernetes deployment
- Recommended: 1GB memory limit
- Check for memory leaks in application logs
- Monitor node-cache TTL settings (currently 5 min TTL for brand assets)

#### 9. Image Not Appearing in Canvas

**Symptom**: Canvas shows blank or images fail to load

**Solution**:
- Check browser console for CORS errors
- Verify S3 URLs are accessible from the browser
- Verify `BUCKET_URL` is correctly configured
- **Note**: Launchpad shared S3 bucket should have proper access policies pre-configured
- Contact Launchpad administrator if images are not accessible

## Scaling

### Horizontal Scaling

```bash
# Scale to 3 replicas
kubectl scale deployment is-social-lite --replicas=3

# Or via Launchpad
launchpad scale --replicas=3
```

**Note**: SQLite is a file-based database and doesn't support multiple writers. For production with multiple replicas:
- Keep replicas at 1-2 for write operations
- Or migrate to PostgreSQL/MySQL for multi-replica support

### Vertical Scaling

```bash
# Update resource limits via Launchpad
launchpad resources:set --memory=2Gi --cpu=1000m

# Or edit Kubernetes deployment
kubectl edit deployment is-social-lite
```

## Backup and Recovery

### Database Backup

```bash
# Backup SQLite database
kubectl exec deployment/is-social-lite -- cat /app/data/app.db > backup-$(date +%Y%m%d).db

# Or access pod and copy manually
kubectl cp <pod-name>:/app/data/app.db ./backup.db
```

### S3 Asset Backup

**Note**: The Launchpad shared S3 bucket may have versioning pre-configured. Contact your Launchpad administrator for backup and recovery policies for the shared S3 bucket.

## Rollback

If deployment fails or issues occur:

```bash
# Rollback to previous deployment
kubectl rollout undo deployment/is-social-lite

# Or via Launchpad
launchpad rollback

# Check rollout status
kubectl rollout status deployment/is-social-lite
```

## Security Recommendations

1. **Always use HTTPS** for production deployments
2. **Rotate API keys** regularly (every 90 days)
3. **Use Cloudflare Zero Trust** for authentication
4. **Enable S3 bucket encryption** at rest
5. **Review CloudWatch/application logs** regularly for security issues
6. **Set resource limits** to prevent resource exhaustion attacks
7. **Keep dependencies updated** with `npm audit` and `npm update`

## Support

For deployment issues:
- Check application logs: `kubectl logs -f deployment/is-social-lite`
- Review troubleshooting section above
- Contact your Launchpad administrator
- File issues in the GitHub repository

## Additional Resources

- [Launchpad Documentation](https://docs.launchpad.example.com) (replace with your org's docs)
- [Kubernetes Documentation](https://kubernetes.io/docs/)
- [Cloudflare Zero Trust Docs](https://developers.cloudflare.com/cloudflare-one/)
- [AWS S3 Documentation](https://docs.aws.amazon.com/s3/)
