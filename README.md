# AVA

imagina's AI colleague, for the atlas.imagina.au ecosystem. Standalone Next.js app at `ava.imagina.au`, launched from the portal's app grid (`APP_CATALOG` in `portal-imagina/lib/apps.ts`). The approved design lives in `../ava-mockup/index.html`.

## Access

Staff sign in once at the portal (shared SSO cookie). What a person can do comes from their `ava` level in the shared EM `effective_app_access` view, read live per request (`lib/permissions.ts`):

- **View**: chat with AVA.
- **Edit**: also manage what AVA knows.
- **None**: no access. The proxy sends them back to the portal.

## How AVA answers

`POST /api/ask` runs an agent (`lib/agent.ts`): it searches, searches again in other words if that falls short, and answers only from the passages it found. Every statement must name its source, and `lib/answer.ts` drops any that can't. With nothing left, AVA says she doesn't have that information. If she couldn't look at all, she says that instead.

- **Where she looks** (`lib/search.ts`): Knowledge Studios' `/api/read/search` (catalog and approved documents) and Atlas Tasks' `/api/context/search` (the Brain's pages), both with the person's own SSO token.
- **Switch**: questions and passages go to an AI model through Vercel AI Gateway, so nothing runs until `AI_KNOWLEDGE_ENABLED=1`. `AVA_MODEL` changes the model.
- **Small talk** gets a short friendly reply with no sources. `ground()` only lets it through when she neither searched nor drafted a statement, so it can't replace an answer.
- **No built-in answers**: AVA holds no knowledge of her own. `/brain` opens Knowledge Studios' catalog.
- `npm test` checks the agent and the grounding rule with a stand-in model.

## Setup

Copy `.env.local.example` to `.env.local` and fill it in (`NPM_TOKEN` needs `read:packages` for `@fidelity-imagina/auth`), then `npm install && npm run dev`. Set `DEV_BYPASS_AUTH=1` to review locally with no portal or database.
