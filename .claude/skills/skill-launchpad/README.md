# Launchpad Deployment Skill

This skill enables Claude to help you build and deploy containerized applications to Kubernetes via Launchpad.

## What It Does

- **Builds container images** from GitHub repositories
- **Deploys to Kubernetes** with automatic SSL, scaling, and monitoring
- **Configures shared resources** (PostgreSQL, Redis, S3)
- **Manages deployments** through the History page (archive, redeploy, view logs)
- **Troubleshoots failures** with intelligent log analysis

## Installation

### Option 1: Skills CLI (Recommended)

Install using the [Vercel Skills CLI](https://github.com/vercel-labs/skills):

```bash
# Project level (recommended)
npx skills add LottieFiles/deployer/apps/mcp-server/skill-launchpad --agent claude-code --yes

# Add .claude/ to .gitignore
echo ".claude/" >> .gitignore
```

For global installation (available across all projects):

```bash
npx skills add LottieFiles/deployer/apps/mcp-server/skill-launchpad --agent claude-code --global --yes
```

### Option 2: MCP Tool

Use the `launchpad_get_skill` MCP tool to get the skill content and installation instructions.

## Requirements

- **API Key**: Required for all operations. Generate at Settings > API Keys in the Deployer UI.
- **MCP Server**: The Deployer MCP server must be configured in your MCP settings.

## Quick Start

1. **Configure MCP Server** in your MCP settings:
   ```json
   {
     "mcpServers": {
       "deployer": {
         "url": "https://deployer-mcp.lottiefiles.com/mcp",
         "headers": {
           "X-Deployer-Api-Key": "your-api-key"
         }
       }
     }
   }
   ```

2. **Deploy an application**:
   ```
   "Deploy my app from https://github.com/myorg/myrepo"
   ```

3. **Claude will**:
   - Detect your project type and build configuration
   - Build a container image
   - Guide you through environment variable configuration
   - Deploy to Kubernetes
   - Provide you with the deployment URL

## Features

### Supported Frameworks

- Next.js, React, Vue, Angular
- Express, NestJS, Fastify
- Vite, Astro
- Any Node.js application

### Supported Task Runners

- mise
- turbo
- nx
- make
- just

### Shared Resources

- **PostgreSQL**: Shared RDS database with per-deployment schemas
- **Redis**: In-namespace Redis deployment
- **S3**: Shared bucket with IRSA authentication

### Auto-Detection

The skill automatically detects:
- Framework and version
- Package manager (npm, pnpm, yarn, bun)
- Task runner and build commands
- Monorepo structure

### History Management

The Deployer UI History page provides:
- **Project overview** with active deployment URLs
- **Build management** with data deletion (preserves audit trail)
- **Redeployment** with automatic env var restoration
- **Application logs** from running pods
- **Project archiving** for completed work

## Updating

If installed with Skills CLI:

```bash
npx skills check   # Check for updates
npx skills update  # Update all skills
```

## Troubleshooting

If builds or deployments fail, Claude can:
- Analyze build logs to identify root causes
- Suggest fixes for common errors
- Help you retry with corrected configuration

## Documentation

- [Environment Variables Guide](references/env-vars-guide.md)
- [Troubleshooting Guide](references/troubleshooting.md)
- [Full Skill Reference](SKILL.md)
