# Shot Prompt Builder

## Gemini suggestions on Vercel

The Gemini API key is read only by the Vercel serverless function; do not put it in `ai.js` or `ai.html`.

1. Deploy this project to Vercel.
2. In the Vercel project settings, add `GEMINI_API_KEY` as an environment variable using a key from Google AI Studio.
3. Redeploy after adding the variable.

For local development, install the Vercel CLI, add `GEMINI_API_KEY` to the local Vercel environment with `vercel env add GEMINI_API_KEY`, then run `vercel dev`. Open the local URL served by Vercel so `/api/suggestions` is available; opening `ai.html` directly will not run the serverless function.
