# Shot Prompt Builder

## Gemini features on Vercel

The Gemini API key is read only by the Vercel serverless functions; do not put it in `ai.js` or `ai.html`. Gemini provides contextual feature suggestions and an optional refined prompt alternative.

1. Deploy this project to Vercel.
2. In the Vercel project settings, add `GEMINI_API_KEY` as an environment variable using a key from Google AI Studio.
3. Redeploy after adding the variable.

For local development, install the Vercel CLI, add `GEMINI_API_KEY` to the local Vercel environment with `vercel env add GEMINI_API_KEY`, then run `vercel dev`. Open the local URL served by Vercel so `/api/suggestions` and `/api/refine` are available; opening `ai.html` directly will not run the serverless functions.
