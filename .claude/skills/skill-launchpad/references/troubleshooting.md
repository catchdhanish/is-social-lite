# Launchpad Troubleshooting Guide

This guide covers common issues and their solutions for Launchpad builds and deployments.

## Build Errors

### Python Not Found

**Error:**
```
./configure: exec: line 7: python: not found
error: No prebuilt Node.js binaries available
```

**Cause:** Alpine Linux doesn't have Python, which is needed to compile Node.js from source when prebuilt binaries aren't available.

**Solution:** The Launchpad builder automatically uses debian-based images for mise projects. If you still see this error:
1. Check if your project uses mise
2. The builder should detect this and use `node:22-slim` instead of `node:22-alpine`
3. If using custom Dockerfile, switch from Alpine to Debian base

### Package Not Found (404)

**Error:**
```
npm ERR! 404 GET https://registry.npmjs.org/@myorg%2fmy-package - Not Found
```

**Cause:** Package doesn't exist or requires authentication.

**Solutions:**

1. **For public packages**: Verify the package name is correct
2. **For private packages**: The builder mounts NPMRC for authentication. Ensure:
   - Your `.npmrc` is configured for your registry
   - The build secret includes proper authentication

### Out of Memory (ENOMEM)

**Error:**
```
FATAL ERROR: CALL_AND_RETRY_LAST Allocation failed - JavaScript heap out of memory
```

**Cause:** Build process ran out of memory.

**Solutions:**

1. Reduce build concurrency:
   ```json
   { "customBuildCommand": "NODE_OPTIONS='--max-old-space-size=4096' npm run build" }
   ```

2. Split into smaller builds for monorepos

3. Contact admin to increase build server memory

### Build Tool Not Found

**Error:**
```
/bin/bash: line 1: tsdown: command not found
```

**Cause:** Build tool isn't available in PATH during build.

**Solutions:**

1. **Add to devDependencies**: Ensure the tool is in `devDependencies`
2. **Use npx**: Change command to `npx tsdown` instead of `tsdown`
3. **Check monorepo hoisting**: In pnpm workspaces, ensure the tool is hoisted or use `pnpm exec`

### Permission Denied (EACCES)

**Error:**
```
EACCES: permission denied, mkdir '/root/.npm'
```

**Cause:** Build process doesn't have write permissions.

**Solutions:**

1. The builder runs as root by default - this shouldn't happen
2. Check if your build script requires specific permissions
3. Review Dockerfile if using custom one

### Build Timeout

**Error:**
```
Build timed out after 15 minutes
```

**Cause:** Build took too long.

**Solutions:**

1. **Optimize build**:
   - Add `.dockerignore` to exclude unnecessary files
   - Reduce build steps
   - Cache dependencies

2. **Split monorepo builds**: Build individual packages separately

3. **Contact admin**: Request increased timeout for large projects

### Docker Build Failed

**Error:**
```
error: failed to solve: failed to compute cache key
```

**Cause:** Docker build context or Dockerfile issue.

**Solutions:**

1. **Check Dockerfile syntax**: Validate your Dockerfile
2. **Check file references**: Ensure all COPY source files exist
3. **Check .dockerignore**: Don't ignore files needed for build

---

## Deployment Errors

### Pod CrashLoopBackOff

**Symptom:** Deployment status shows `CrashLoopBackOff`

**Cause:** Application crashes immediately after starting.

**Debugging:**

1. Get application logs:
   ```
   Use launchpad_application_logs with namespace and deploymentName
   ```

2. Common causes:
   - Missing environment variables
   - Database connection failure
   - Port conflict
   - Unhandled startup error

**Solutions:**

1. **Check env vars**: Ensure all required variables are set
2. **Check database**: Verify RDS connection with correct component
3. **Check port**: Ensure `containerPort` matches your app's port
4. **Add error handling**: Wrap startup code in try-catch

### ImagePullBackOff

**Symptom:** Deployment status shows `ImagePullBackOff`

**Cause:** Kubernetes can't pull the container image.

**Solutions:**

1. **Verify build succeeded**: Check build status is `success`
2. **Check image reference**: Image tag should match build output
3. **Registry authentication**: Usually handled automatically

### Pending (Stuck)

**Symptom:** Deployment stays in `Pending` status

**Cause:** Kubernetes can't schedule the pod.

**Solutions:**

1. **Wait**: Cluster might be provisioning nodes
2. **Check resources**: Cluster might be at capacity
3. **Contact admin**: May need to free up resources

### Missing Environment Variable

**Error (in app logs):**
```
Error: DATABASE_URL is required but not set
```

**Cause:** Required env var not configured in deployment.

**Solutions:**

1. Review env var configuration
2. Ensure shared resource flags are correct
3. Redeploy with missing variables

### Database Connection Timeout

**Error:**
```
Error: connect ETIMEDOUT
```

**Cause:** Can't reach database.

**Solutions:**

1. **Verify RDS component**: Use correct component (`url`, `host`, etc.)
2. **Check schema**: Ensure using deployment's schema
3. **Network policy**: Cluster should allow RDS access

### Health Check Failure

**Symptom:** Pod restarts repeatedly

**Cause:** Health check endpoint not responding.

**Solutions:**

1. **Add health endpoint**:
   ```typescript
   app.get('/health', (req, res) => res.status(200).send('OK'));
   ```

2. **Check port**: Health check uses `containerPort`
3. **Check startup time**: App might need more time to start

---

## Detection Errors

### No Build Command Detected

**Warning:**
```
Could not detect build command. Found mise but no build task defined.
```

**Cause:** Task runner detected but no standard build task.

**Solutions:**

1. **Add build task** to your task runner config:
   ```toml
   # mise.toml
   [tasks.build]
   run = "npm run build"
   ```

2. **Use custom command**: Provide `customBuildCommand` in the build request

### Framework Not Detected

**Warning:**
```
Could not detect framework.
```

**Cause:** No recognizable framework in `package.json`.

**Solutions:**

1. Usually not a problem - Railpack will still build
2. Ensure `package.json` has framework as dependency
3. Provide custom commands if needed

---

## Common Fixes

### Retry with Custom Commands

If auto-detection fails:

```json
{
  "customInstallCommand": "pnpm install --frozen-lockfile",
  "customBuildCommand": "pnpm build",
  "customStartCommand": "node dist/server.js"
}
```

### Check Existing Deployments

Before deploying, check if repo already has deployments:

```
Use launchpad_list with github_url filter
```

### View Full Logs

For detailed debugging:

1. **Build logs**: `launchpad_build_logs`
2. **Deployment logs**: `launchpad_deployment_logs`
3. **Application logs**: `launchpad_application_logs`

### Clean Restart

If deployment is in bad state:

1. Delete the deployment: `launchpad_delete`
2. Rebuild from scratch: `launchpad_build`
3. Redeploy: `launchpad_deploy`

---

## Getting Help

If issues persist:

1. **Gather information**:
   - Build ID or Deployment ID
   - Error messages from logs
   - Steps to reproduce

2. **Check documentation**:
   - [Environment Variables Guide](env-vars-guide.md)
   - [Main Skill Reference](../SKILL.md)

3. **Contact support**:
   - Open issue on GitHub
   - Contact Launchpad administrators
