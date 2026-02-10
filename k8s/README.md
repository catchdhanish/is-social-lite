# Kubernetes Deployment Manifests

This directory contains Kubernetes manifests for deploying the Instagram Story Generator.

## Files

- **deployment.yaml**: Main Kubernetes Deployment, Service, and PersistentVolumeClaim
- **configmap.yaml**: ConfigMap for non-sensitive configuration
- **secrets.yaml.example**: Template for Kubernetes Secrets (DO NOT commit actual secrets)

## Quick Start

### 1. Configure Secrets

```bash
# Copy the example file
cp k8s/secrets.yaml.example k8s/secrets.yaml

# Edit secrets.yaml with your actual credentials
vim k8s/secrets.yaml

# Apply secrets to cluster
kubectl apply -f k8s/secrets.yaml

# Delete local file (already in .gitignore)
rm k8s/secrets.yaml
```

### 2. Configure Settings

Edit `k8s/configmap.yaml` with your AWS region, S3 bucket, and optional CDN/public URL:

```bash
vim k8s/configmap.yaml
kubectl apply -f k8s/configmap.yaml
```

### 3. Deploy Application

```bash
kubectl apply -f k8s/deployment.yaml
```

### 4. Verify Deployment

```bash
# Check pod status
kubectl get pods -l app=instagram-story-generator

# Check deployment
kubectl get deployment instagram-story-generator

# Check service
kubectl get service instagram-story-generator

# Test health check
kubectl port-forward service/instagram-story-generator 8080:80
curl http://localhost:8080/health
```

## Health Check

The deployment includes both liveness and readiness probes that use the `/health` endpoint:

- **Liveness Probe**: Checks if the container is alive (restarts if failing)
  - Path: `/health`
  - Initial delay: 30s
  - Period: 30s
  - Timeout: 10s
  - Failure threshold: 3

- **Readiness Probe**: Checks if the container is ready to serve traffic
  - Path: `/health`
  - Initial delay: 10s
  - Period: 10s
  - Timeout: 5s
  - Failure threshold: 3

The health endpoint checks:
- ✅ Database connectivity (SQLite)
- ✅ S3 access (AWS credentials and bucket)
- ⏭️ Claude API (not checked to avoid unnecessary API calls)
- ⏭️ Gemini API (not checked to avoid unnecessary API calls)

## Monitoring

### View Logs

```bash
kubectl logs -f deployment/instagram-story-generator
```

### Check Health

```bash
kubectl port-forward service/instagram-story-generator 8080:80
curl http://localhost:8080/health | jq
```

### Scale Deployment

```bash
# Scale to 3 replicas
kubectl scale deployment instagram-story-generator --replicas=3

# Check status
kubectl get pods -l app=instagram-story-generator
```

## Resource Configuration

The deployment is configured with:
- **Memory**: 512Mi request, 1Gi limit
- **CPU**: 500m request, 1000m limit
- **Replicas**: 2 (default)

Adjust in `deployment.yaml` based on your workload.

## Storage

The deployment uses a PersistentVolumeClaim (PVC) for SQLite database:
- **Size**: 5Gi
- **Access Mode**: ReadWriteOnce
- **Storage Class**: standard (adjust based on your cluster)

**Note**: SQLite is file-based with a single writer. For multi-replica deployments, consider:
- Using a shared database (PostgreSQL, MySQL)
- Or ensuring only one replica writes to the database

## Troubleshooting

### Pod not starting

```bash
kubectl describe pod <pod-name>
kubectl logs <pod-name>
```

### Health check failing

```bash
kubectl port-forward <pod-name> 8080:3000
curl http://localhost:8080/health
```

### Database issues

```bash
kubectl exec -it <pod-name> -- ls -la /app/data
kubectl exec -it <pod-name> -- sqlite3 /app/data/app.db "SELECT 1;"
```

### S3 access issues

```bash
kubectl logs <pod-name> | grep S3
kubectl get secret app-secrets -o yaml
```

## Security Notes

- Never commit `secrets.yaml` to version control (it's in .gitignore)
- Use RBAC to limit access to Secrets
- Rotate API keys and credentials regularly
- Use network policies to restrict pod-to-pod communication
- Enable encryption at rest for Secrets in etcd
