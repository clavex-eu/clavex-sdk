# create-clavex-app — Vite + React

For new Vite projects use the current patch of Node 26 LTS. Node 24 and
22 (22.12 or later) are also supported. The CLI retains its Node 18 floor
for other templates. The Node SDK is server-side and is neither required
nor bundled by this SPA.

Choose an unused directory name, the API base URL, the tenant's exact OIDC
issuer, organization UUID and a credential authorized to create clients.
Use a tenant-scoped management key with clients:write or a management
JWT. Use HTTPS for the API and issuer, including local RP logout.
The CLI rejects registration redirects. Enter the canonical API URL. The CLI creates a public client
through the organization clients API. Configure the tenant to allow the
development origin if necessary. After generation run `npm install`,
commit the new project lockfile and configure local HTTPS before dev or
preview. Supply a trusted localhost certificate as .certs/localhost.pem
and its matching key as .certs/localhost-key.pem. Keep both out of Git.
For example, with mkcert and an already trusted local CA:

```sh
mkdir -p .certs
mkcert -cert-file .certs/localhost.pem -key-file .certs/localhost-key.pem localhost
npm run dev
```

Open
https://localhost:3000 and keep the port free. Run `npm run build` then
`npm run preview` with the dev server stopped. Deploy only the static
dist directory, with SPA fallback for /callback, using a separate public
registration for the deployed origin. Never expose a development server.

## Existing Vite 5 projects

Do not run the generator over existing files. Work on a branch, preserve
the old lockfile in Git and review the [Vite 6](https://v6.vite.dev/guide/migration),
[Vite 7](https://v7.vite.dev/guide/migration) and
[Vite 8](https://vite.dev/guide/migration) changes, especially Node,
browser targets, custom plugins, Babel transforms and Rolldown options.
For an unmodified React starter use a supported Node LTS and run:

```sh
npm install -D vite@~8.3.8 @vitejs/plugin-react@6.3.1
npm ls vite rolldown @vitejs/plugin-react
npm ci
npm run build
```

Keep React 18 and TypeScript 5 with bundler resolution, noEmit, react-jsx
and vite/client types. The tested SDK pair is @clavex/react 1.1.1 and
@clavex/ui 0.1.0. Pass VITE_CLAVEX_URL and VITE_CLAVEX_CLIENT_ID explicitly
via import.meta.env. Read isLoaded from useUser. Mount ClavexProvider once
around the app so only one handler consumes the PKCE callback. Remove
unused callback components after checking your own routes.

Check the client type. A confidential quick registration belongs behind
a server. For browser-only use register a public authorization-code client
with S256 PKCE, exact redirect https://localhost:3000/callback and logout
return at the exact tenant issuer followed by /account/login (single
slash). Set postLogoutRedirectUri on ClavexProvider to that same URL.
After confirmation the user stays on the tenant login page. Reopen the
SPA to sign in again. This respects the same-origin confirmation form
policy on Clavex 3.2.2. Set both dev and preview to localhost, port 3000,
strictPort and HTTPS using the local certificate and key above. Do not
disable certificate checks or weaken the issuer's browser security policy.
Keep existing server registrations separate. Exclude .env.local from Git
and keep secrets out of browser projects, including comments. Rotate any
exposed credentials. Verify sign-in, callback, sign-out and your own routes
in development and preview before adopting the new lock. If blocked,
revert the branch and keep obsolete Vite servers stopped.

## 0.2.1 maintenance

This patch loads only the three prompts used by the CLI and removes the
unused editor dependency. No change to existing projects is performed.
Use the Vite option for a new SPA. The legacy Next.js templates are
separate from the maintained examples and still require dependency review.
