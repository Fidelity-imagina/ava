# AVA

imagina's AI colleague, for the atlas.imagina.au ecosystem. Standalone Next.js app at `ava.imagina.au`, launched from the portal's app grid (`APP_CATALOG` in `portal-imagina/lib/apps.ts`). The approved design lives in `../ava-mockup/index.html`.

## Access

Staff sign in once at the portal (shared SSO cookie). What a person can do comes from their `ava` level in the shared EM `effective_app_access` view, read live per request (`lib/permissions.ts`):

- **View**: chat with AVA.
- **Edit**: also manage what AVA knows.
- **None**: no access. The proxy sends them back to the portal.

## Sources

- **Knowledge items**: sample data in `lib/knowledge.ts` for now.
- **The catalog** (live): every question is also put to Knowledge Studios' `GET /api/read/assets` by `app/api/catalog`, which forwards the person's own SSO cookie as a Bearer token, so Knowledge Studios answers for that person, never for AVA. A catalog source says who owns it, and anything its owners haven't verified is labelled Unverified (`lib/catalog.ts`, `components/AssetDetail.tsx`). `KNOWLEDGE_STUDIOS_URL` overrides the address (default the live app). If Knowledge Studios can't be reached, the answer simply has no catalog sources.

## Setup

Copy `.env.local.example` to `.env.local` and fill it in (`NPM_TOKEN` needs `read:packages` for `@fidelity-imagina/auth`), then `npm install && npm run dev`. Set `DEV_BYPASS_AUTH=1` to review locally with no portal or database.
