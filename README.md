# Image Background Remover

An English-language MVP for removing the background from one JPG or PNG image. Cloudflare Pages serves the static site, a same-site Pages Function forwards the untouched request through a Service Binding, and a private API Worker streams the image to remove.bg and the transparent PNG back for preview and download.

The application does not create image storage. Uploaded image bodies must not be written to R2, KV, D1, Cache API, a database, or the file system.

## Stack

- Next.js 16 App Router, React 19, TypeScript and Tailwind CSS 4.
- Cloudflare Pages for the statically exported Next.js site.
- A Pages Function and Service Binding for the same-site `/api/remove-background` route.
- A private Cloudflare API Worker for request protection and the remove.bg stream.
- Cloudflare Turnstile for server-verified request protection.
- Cloudflare Workers Rate Limiting with the temporary MVP limit of five requests per 60 seconds per connecting IP and Cloudflare location.
- remove.bg for background removal.

## Local setup

Use Node.js 20.9 or newer.

```powershell
npm install
Copy-Item .env.example .env.local
Copy-Item .dev.vars.example worker/.dev.vars
npm run dev
```

Set `NEXT_PUBLIC_SITE_URL` and the public `NEXT_PUBLIC_TURNSTILE_SITE_KEY` in `.env.local`. Set the real `REMOVE_BG_API_KEY` and `TURNSTILE_SECRET_KEY` only in `worker/.dev.vars` for local development. Both local files are ignored by Git. Keeping the Worker secrets below `worker/` prevents the Pages development runtime from receiving them. Never place a real secret in a tracked file or command output.

For Turnstile-only local testing, use Cloudflare's official testing keys from its testing documentation. Do not use production keys in automated tests.

## Validation

```powershell
npm run test
npm run lint
npm run build
npm run cf-typegen
npm run preview
```

`npm run dev` serves only the static Next.js frontend. For a production-like preview, run `npm run worker:dev` in one terminal, then run `npm run preview` in another. The two-process setup keeps API secrets out of the Pages runtime while connecting `BACKGROUND_REMOVAL_API` to the local Worker.

## Runtime values

| Name | Visibility | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Public build value | Canonical, sitemap and Open Graph base URL. |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Public build value | Renders the Turnstile widget in the browser. |
| `REMOVE_BG_API_KEY` | API Worker Secret | Authenticates the private Worker to remove.bg. |
| `TURNSTILE_SECRET_KEY` | API Worker Secret | Validates Turnstile tokens through Siteverify. |
| `RATE_LIMITER` | API Worker binding | Applies the temporary five-per-minute abuse limit. |
| `BACKGROUND_REMOVAL_API` | Pages Service Binding | Connects the same-site Function to the private API Worker. |

The rate-limit namespace in `wrangler.worker.jsonc` must be checked for uniqueness inside the target Cloudflare account before deployment. The current limit is an abuse brake, not an accurate cost counter: Cloudflare documents the binding as permissive, eventually consistent, and local to each Cloudflare location.

## Request path

The browser submits `multipart/form-data` to `POST /api/remove-background`. It uses the fixed upload name `upload.jpg` or `upload.png`, includes `size=auto` and `format=png`, and sends the Turnstile token in `X-Turnstile-Token`.

The Pages Function forwards the original request through `BACKGROUND_REMOVAL_API` without reading the body. The private Worker validates the multipart envelope and total request length, applies rate limiting, verifies the Turnstile token, adds the remove.bg API key, and forwards the existing request body stream. Neither layer calls `request.formData()`, `request.arrayBuffer()`, or an equivalent full-body buffer. Successful PNG bodies are returned through both layers as a stream with explicit no-store headers.

The API Worker and Pages project deploy separately from the same repository. Deploy `image-background-remover-api` first with `npx wrangler deploy --config wrangler.worker.jsonc`; keep its `workers.dev` route disabled. Then connect the Pages project, use `npm run build`, and publish `out`. The Pages configuration declares the Service Binding and therefore cannot deploy before the target Worker exists.

## Production blockers

No Cloudflare deployment has been performed. Before public launch, the project still needs separate API Worker and Pages projects, encrypted Worker Secrets, the Pages build variables and Service Binding, a confirmed brand and domain, operator and contact details for the legal pages, the Cloudflare account plan, a reviewed rate-limit namespace and threshold, and end-to-end testing with an approved image set and real API-credit accounting.
