# Rate Limit Testing Guide

This document describes how to test the OpenRouter API rate limit handling implementation.

## What Was Implemented

The rate limit handling system includes:
- ✅ Detection of 429 (rate limit) responses from OpenRouter
- ✅ Automatic retry with exponential backoff (1s, 2s, 4s delays, max 3 retries)
- ✅ User-friendly error messages after max retries exhausted
- ✅ Detailed logging with model name, endpoint, and retry attempt number
- ✅ OpenRouter-specific error format parsing

## Expected Behavior

### Normal Operation (No Rate Limit)
```
Request → Success (immediate response)
```

### Rate Limited (Recovers Before Max Retries)
```
Request → 429 Rate Limit
  ↓ Wait 1s
Retry 1 → 429 Rate Limit
  ↓ Wait 2s
Retry 2 → Success
Response to user ✅
```

**Logs:**
```
Rate limit error [google/gemini-2.5-flash-image @ generateBackground] - Attempt 1/3
Retry attempt 1/3 after 1000ms delay [google/gemini-2.5-flash-image @ generateBackground]: ...
Rate limit error [google/gemini-2.5-flash-image @ generateBackground] - Attempt 2/3
Retry attempt 2/3 after 2000ms delay [google/gemini-2.5-flash-image @ generateBackground]: ...
Background generation cost: $0.039000
```

### Rate Limited (Max Retries Exhausted)
```
Request → 429 Rate Limit
  ↓ Wait 1s
Retry 1 → 429 Rate Limit
  ↓ Wait 2s
Retry 2 → 429 Rate Limit
  ↓ Wait 4s
Retry 3 → 429 Rate Limit
Error to user ❌
```

**User-facing error:**
```json
{
  "error": "AI service error",
  "message": "AI service is busy, please try again in a moment. If this persists, you may have exceeded your rate limit."
}
```

**Logs:**
```
Rate limit error [google/gemini-2.5-flash-image @ generateBackground] - Attempt 1/3
Retry attempt 1/3 after 1000ms delay [google/gemini-2.5-flash-image @ generateBackground]: ...
Rate limit error [google/gemini-2.5-flash-image @ generateBackground] - Attempt 2/3
Retry attempt 2/3 after 2000ms delay [google/gemini-2.5-flash-image @ generateBackground]: ...
Rate limit error [google/gemini-2.5-flash-image @ generateBackground] - Attempt 3/3
Retry attempt 3/3 after 4000ms delay [google/gemini-2.5-flash-image @ generateBackground]: ...
All 3 retry attempts exhausted [google/gemini-2.5-flash-image @ generateBackground]
```

## How to Test

### Method 1: Natural Rate Limiting (Recommended)
1. Start the development server:
   ```bash
   npm run dev:mock-s3  # Terminal 1
   npm run dev          # Terminal 2
   ```

2. Open the frontend application

3. Rapidly make multiple background generation requests (click "Regenerate" button many times quickly)

4. Monitor server logs for rate limit warnings

5. Verify that:
   - Requests automatically retry with exponential backoff
   - Detailed logs show model name and retry attempt
   - User sees friendly error message if all retries exhausted

### Method 2: Simulated 429 Error (Advanced)
For more controlled testing, you can temporarily modify the code to simulate rate limit errors:

1. Edit `src/services/ai.ts` in the `callOpenRouter` or `generateBackground` method

2. Before the actual API call, add a simulated 429 response:
   ```typescript
   // TESTING ONLY - Remove after testing
   if (Math.random() > 0.3) { // 70% chance of rate limit
     const error = new Error('OpenRouter API error: 429 - Rate limit exceeded: limit_rpd/google:gemini-2.5-flash-image');
     (error as any).status = 429;
     throw error;
   }
   ```

3. Make requests and observe:
   - Retry logic kicks in automatically
   - Exponential backoff delays (1s → 2s → 4s)
   - Context-aware logging
   - User-friendly error after max retries

4. **IMPORTANT:** Remove the simulation code after testing!

### Method 3: Check OpenRouter Dashboard
1. Go to https://openrouter.ai/
2. Check your account's rate limit status
3. Monitor requests/minute or requests/day limits
4. Intentionally exceed limits to trigger real 429 responses

## Expected Log Output

### Successful Retry (Rate Limit Recovered)
```
Rate limit error [anthropic/claude-3.5-sonnet @ analyzeAsset] - Attempt 1/3 { details: { message: 'Rate limit exceeded: limit_rpd/...' } }
Retry attempt 1/3 after 1000ms delay [anthropic/claude-3.5-sonnet @ analyzeAsset]: OpenRouter API error: 429 - ...
AI analysis cost: $0.000045 for asset 123
```

### Failed After Max Retries
```
Rate limit error [google/gemini-2.5-flash-image @ generateBackground] - Attempt 1/3 { details: { ... } }
Retry attempt 1/3 after 1000ms delay [google/gemini-2.5-flash-image @ generateBackground]: ...
Rate limit error [google/gemini-2.5-flash-image @ generateBackground] - Attempt 2/3 { details: { ... } }
Retry attempt 2/3 after 2000ms delay [google/gemini-2.5-flash-image @ generateBackground]: ...
Rate limit error [google/gemini-2.5-flash-image @ generateBackground] - Attempt 3/3 { details: { ... } }
Retry attempt 3/3 after 4000ms delay [google/gemini-2.5-flash-image @ generateBackground]: ...
All 3 retry attempts exhausted [google/gemini-2.5-flash-image @ generateBackground]
Gemini API error: Error: AI service is busy, please try again in a moment. If this persists, you may have exceeded your rate limit.
```

## Verification Checklist

- [ ] 429 rate limit errors are automatically detected
- [ ] Retry happens with exponential backoff (1s, 2s, 4s delays)
- [ ] Logs include model name (e.g., `google/gemini-2.5-flash-image`)
- [ ] Logs include endpoint name (e.g., `generateBackground`)
- [ ] Logs show retry attempt number (e.g., `Attempt 2/3`)
- [ ] Rate limit details are extracted and logged
- [ ] User sees friendly error message after max retries
- [ ] Error message does NOT expose technical details like "429" or "limit_rpd"
- [ ] Non-retryable errors (400, 401, 403, 404) fail immediately without retry
- [ ] Network errors and 5xx errors are also retried

## OpenRouter Rate Limit Documentation

OpenRouter rate limits vary by model and account tier. Common limits include:
- **Free tier**: 10 requests/minute per model
- **Paid tier**: 200+ requests/minute per model

Rate limit response format:
```json
{
  "error": {
    "message": "Rate limit exceeded: limit_rpd/google:gemini-2.5-flash-image",
    "code": 429,
    "metadata": {
      "headers": {
        "X-RateLimit-Limit": "10",
        "X-RateLimit-Remaining": "0",
        "X-RateLimit-Reset": "1707584400000"
      }
    }
  }
}
```

For more details, see: https://openrouter.ai/docs/api/reference/limits

## Sources
- [OpenRouter API Rate Limits Documentation](https://openrouter.ai/docs/api/reference/limits)
- [OpenRouter Error Handling Guide](https://openrouter.ai/docs/api/reference/errors-and-debugging)
