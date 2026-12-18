#!/usr/bin/env node
/**
 * create-clavex-app — Scaffold a new app wired to Clavex identity in < 5 minutes.
 *
 * Flow:
 *   1. Prompt: app name + framework
 *   2. Prompt: Clavex URL + org slug + org ID + admin token
 *   3. Register a public SPA client or use quick-register for Next.js
 *   4. Scaffold project from embedded template
 *   5. Write .env.local with client credentials
 *   6. Print "npm install && npm run dev"
 */
import input from "@inquirer/input";
import password from "@inquirer/password";
import select from "@inquirer/select";
import chalk from "chalk";
import ora from "ora";
import { existsSync, mkdirSync, writeFileSync } from "fs";
import { join, dirname } from "path";

// ── Types ─────────────────────────────────────────────────────────────────────

type Framework = "nextjs-app" | "nextjs-pages" | "vite-react";

interface Credentials {
  clientId: string;
  clientSecret: string;
  issuer: string;
}

interface ProjectVars {
  appName: string;
  framework: Framework;
  creds: Credentials;
}

// ── Templates ─────────────────────────────────────────────────────────────────

const NEXT_APP_LAYOUT = `import type { Metadata } from "next";
import { ClavexProvider } from "@clavex/react";
import "@clavex/ui/styles.css";

export const metadata: Metadata = { title: process.env.NEXT_PUBLIC_APP_NAME ?? "My App" };

// issuer and clientId are read from NEXT_PUBLIC_CLAVEX_URL / NEXT_PUBLIC_CLAVEX_CLIENT_ID
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ClavexProvider>
          {children}
        </ClavexProvider>
      </body>
    </html>
  );
}
`;

const NEXT_APP_PAGE = `"use client";
import { useUser, useSignIn, useSignOut } from "@clavex/react";

export default function Home() {
  const { user, isSignedIn, isLoading } = useUser();
  const { signIn } = useSignIn();
  const { signOut } = useSignOut();

  if (isLoading) return <p>Loading…</p>;

  return (
    <main style={{ padding: "2rem", fontFamily: "sans-serif" }}>
      <h1>Welcome to your Clavex app</h1>
      {isSignedIn ? (
        <>
          <p>Hello, {user?.name ?? user?.email}!</p>
          <button onClick={() => signOut()}>Sign out</button>
        </>
      ) : (
        <button onClick={() => signIn()}>Sign in with Clavex</button>
      )}
    </main>
  );
}
`;

const NEXT_APP_CALLBACK = `"use client";
import { useEffect } from "react";
import { useHandleRedirectCallback } from "@clavex/react";
import { useRouter } from "next/navigation";

export default function CallbackPage() {
  const { handleRedirectCallback } = useHandleRedirectCallback();
  const router = useRouter();

  useEffect(() => {
    handleRedirectCallback()
      .then((appState) => router.replace(appState?.returnTo ?? "/"))
      .catch(() => router.replace("/"));
  }, []);

  return <p>Completing sign in…</p>;
}
`;

const NEXT_PAGES_APP = `import type { AppProps } from "next/app";
import { ClavexProvider } from "@clavex/react";
import "@clavex/ui/styles.css";

// issuer and clientId are read from NEXT_PUBLIC_CLAVEX_URL / NEXT_PUBLIC_CLAVEX_CLIENT_ID
export default function App({ Component, pageProps }: AppProps) {
  return (
    <ClavexProvider>
      <Component {...pageProps} />
    </ClavexProvider>
  );
}
`;

const NEXT_PAGES_INDEX = `import { useUser, useSignIn, useSignOut } from "@clavex/react";

export default function Home() {
  const { user, isSignedIn, isLoading } = useUser();
  const { signIn } = useSignIn();
  const { signOut } = useSignOut();

  if (isLoading) return <p>Loading…</p>;

  return (
    <main style={{ padding: "2rem", fontFamily: "sans-serif" }}>
      <h1>Welcome to your Clavex app</h1>
      {isSignedIn ? (
        <>
          <p>Hello, {user?.name ?? user?.email}!</p>
          <button onClick={() => signOut()}>Sign out</button>
        </>
      ) : (
        <button onClick={() => signIn()}>Sign in with Clavex</button>
      )}
    </main>
  );
}
`;

const NEXT_PAGES_CALLBACK = `import { useEffect } from "react";
import { useHandleRedirectCallback } from "@clavex/react";
import { useRouter } from "next/router";

export default function CallbackPage() {
  const { handleRedirectCallback } = useHandleRedirectCallback();
  const router = useRouter();

  useEffect(() => {
    handleRedirectCallback()
      .then((appState) => router.replace(appState?.returnTo ?? "/"))
      .catch(() => router.replace("/"));
  }, []);

  return <p>Completing sign in…</p>;
}
`;

const VITE_MAIN = `import ReactDOM from "react-dom/client";
import { ClavexProvider } from "@clavex/react";
import "@clavex/ui/styles.css";
import App from "./App";

// The provider consumes the PKCE callback on mount. Mount it once.
ReactDOM.createRoot(document.getElementById("root")!).render(
  <ClavexProvider
    issuer={import.meta.env.VITE_CLAVEX_URL}
    clientId={import.meta.env.VITE_CLAVEX_CLIENT_ID}
    redirectUri={window.location.origin + "/callback"}
    postLogoutRedirectUri={import.meta.env.VITE_CLAVEX_URL.replace(/\\/$/, "") + "/account/login"}
    onRedirectCallback={() => window.history.replaceState(null, "", "/")}
  >
    <App />
  </ClavexProvider>,
);
`;

const VITE_APP = `import { useUser, useSignIn, useSignOut } from "@clavex/react";

export default function App() {
  const { user, isSignedIn, isLoaded } = useUser();
  const { signIn } = useSignIn();
  const { signOut } = useSignOut();

  if (!isLoaded) return <p>Loading…</p>;

  return (
    <main style={{ padding: "2rem", fontFamily: "sans-serif" }}>
      <h1>Welcome to your Clavex app</h1>
      {isSignedIn ? (
        <>
          <p>Hello, {user?.name ?? user?.email}!</p>
          <button onClick={() => signOut()}>Sign out</button>
        </>
      ) : (
        <button onClick={() => signIn()}>Sign in with Clavex</button>
      )}
    </main>
  );
}
`;

// ── Scaffolding ───────────────────────────────────────────────────────────────

function write(dir: string, rel: string, content: string): void {
  const abs = join(dir, rel);
  const parent = dirname(abs);
  if (parent !== dir) mkdirSync(parent, { recursive: true });
  writeFileSync(abs, content, "utf8");
}

function scaffoldNextjsApp(dir: string, v: ProjectVars): void {
  const { appName } = v;
  const { clientId, issuer } = v.creds;

  write(dir, "app/layout.tsx", NEXT_APP_LAYOUT);
  write(dir, "app/page.tsx", NEXT_APP_PAGE);
  write(dir, "app/callback/page.tsx", NEXT_APP_CALLBACK);
  write(dir, ".env.local", envLocal("nextjs", issuer, clientId, v.creds.clientSecret));
  write(dir, "package.json", JSON.stringify({
    name: appName,
    version: "0.1.0",
    private: true,
    scripts: { dev: "next dev", build: "next build", start: "next start" },
    dependencies: {
      next: "^14.0.0",
      react: "^18.0.0",
      "react-dom": "^18.0.0",
      "@clavex/react": "latest",
      "@clavex/ui": "latest",
    },
    devDependencies: { typescript: "^5.0.0", "@types/node": "^20", "@types/react": "^18", "@types/react-dom": "^18" },
  }, null, 2));
  write(dir, "tsconfig.json", JSON.stringify({
    compilerOptions: { target: "es5", lib: ["dom", "esnext"], allowJs: true, skipLibCheck: true, strict: true, jsx: "preserve", incremental: true, plugins: [{ name: "next" }], paths: { "@/*": ["./*"] } },
    include: ["next-env.d.ts", "**/*.ts", "**/*.tsx"],
    exclude: ["node_modules"],
  }, null, 2));
}

function scaffoldNextjsPages(dir: string, v: ProjectVars): void {
  const { appName } = v;
  const { clientId, issuer } = v.creds;

  write(dir, "pages/_app.tsx", NEXT_PAGES_APP);
  write(dir, "pages/index.tsx", NEXT_PAGES_INDEX);
  write(dir, "pages/callback.tsx", NEXT_PAGES_CALLBACK);
  write(dir, ".env.local", envLocal("nextjs", issuer, clientId, v.creds.clientSecret));
  write(dir, "package.json", JSON.stringify({
    name: appName,
    version: "0.1.0",
    private: true,
    scripts: { dev: "next dev", build: "next build", start: "next start" },
    dependencies: {
      next: "^14.0.0",
      react: "^18.0.0",
      "react-dom": "^18.0.0",
      "@clavex/react": "latest",
      "@clavex/ui": "latest",
    },
    devDependencies: { typescript: "^5.0.0", "@types/node": "^20", "@types/react": "^18", "@types/react-dom": "^18" },
  }, null, 2));
}

function scaffoldViteReact(dir: string, v: ProjectVars): void {
  const { appName } = v;
  const { clientId, issuer } = v.creds;

  write(dir, "src/main.tsx", VITE_MAIN);
  write(dir, "src/App.tsx", VITE_APP);
  write(dir, ".gitignore", ".certs/\n.env.local\nnode_modules/\ndist/\n");
  write(dir, "index.html", `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${appName}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`);
  write(dir, "vite.config.ts", `import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ command }) => {
  if (command === "build") return { plugins: [react()] };
  // Match the exact registered redirect and Clavex form-action policy.
  const local = {
    host: "localhost", port: 3000, strictPort: true,
    https: {
      cert: readFileSync(".certs/localhost.pem"),
      key: readFileSync(".certs/localhost-key.pem"),
    },
  };
  return { plugins: [react()], server: local, preview: local };
});
`);
  write(dir, ".env.local", envLocal("vite", issuer, clientId, v.creds.clientSecret));
  write(dir, "package.json", JSON.stringify({
    name: appName,
    version: "0.1.0",
    private: true,
    type: "module",
    engines: { node: "^22.12.0 || ^24.0.0 || ^26.0.0" },
    scripts: { dev: "vite", build: "tsc && vite build", preview: "vite preview" },
    dependencies: {
      react: "^18.0.0",
      "react-dom": "^18.0.0",
      "@clavex/react": "1.1.1",
      "@clavex/ui": "0.1.0",
    },
    devDependencies: {
      "@vitejs/plugin-react": "6.3.1",
      "@types/node": "^22.12.0",
      typescript: "^5.0.0",
      "@types/react": "^18",
      "@types/react-dom": "^18",
      vite: "~8.3.8",
    },
  }, null, 2));
  write(dir, "tsconfig.json", JSON.stringify({
    compilerOptions: { types: ["vite/client"], target: "ES2020", lib: ["ES2020", "DOM", "DOM.Iterable"], module: "ESNext", skipLibCheck: true, moduleResolution: "bundler", allowImportingTsExtensions: true, resolveJsonModule: true, isolatedModules: true, noEmit: true, jsx: "react-jsx", strict: true, noUnusedLocals: true, noUnusedParameters: true, noFallthroughCasesInSwitch: true },
    include: ["src"],
    references: [{ path: "./tsconfig.node.json" }],
  }, null, 2));
  write(dir, "tsconfig.node.json", JSON.stringify({
    compilerOptions: { composite: true, skipLibCheck: true, module: "ESNext", moduleResolution: "bundler", allowSyntheticDefaultImports: true },
    include: ["vite.config.ts"],
  }, null, 2));
}

function envLocal(type: "nextjs" | "vite", issuer: string, clientId: string, clientSecret: string): string {
  if (type === "nextjs") {
    return [
      `# Clavex — auto-generated by create-clavex-app`,
      `NEXT_PUBLIC_CLAVEX_URL=${issuer}`,
      `NEXT_PUBLIC_CLAVEX_CLIENT_ID=${clientId}`,
      `# Keep this secret — never expose to the browser`,
      `CLAVEX_CLIENT_SECRET=${clientSecret}`,
      "",
    ].join("\n");
  }
  return [
    `# Clavex — auto-generated by create-clavex-app`,
    `VITE_CLAVEX_URL=${issuer}`,
    `VITE_CLAVEX_CLIENT_ID=${clientId}`,
    "",
  ].join("\n");
}

// ── Main ──────────────────────────────────────────────────────────────────────

function validateEndpoint(value: string): true | string {
  try {
    const url = new URL(value);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (!url.username && !url.password && !url.search && !url.hash &&
        (url.protocol === "https:" || (local && url.protocol === "http:")) &&
        !/[\s$#]/.test(value)) return true;
  } catch { /* prompt again */ }
  return "Enter an HTTPS URL without credentials, query or fragment (HTTP only for loopback development)";
}

async function main(): Promise<void> {
  console.log();
  console.log(chalk.bold.blue("  create-clavex-app") + chalk.dim("  — auth in 5 minutes"));
  console.log();

  // ── Step 1: Project info ──────────────────────────────────────────────────

  const appName = await input({
    message: "App name",
    default: "my-clavex-app",
    validate: (v) => (v.trim().length > 0 ? true : "App name is required"),
  });

  const framework = await select<Framework>({
    message: "Framework",
    choices: [
      { name: "Next.js 14  (App Router)", value: "nextjs-app" },
      { name: "Next.js 14  (Pages Router)", value: "nextjs-pages" },
      { name: "Vite + React", value: "vite-react" },
    ],
  });

  const spa = framework === "vite-react";
  if (spa && !/^[a-z0-9][a-z0-9._-]{0,119}$/.test(appName)) {
    throw new Error("Use a lowercase project name with letters, digits, dots, underscores or hyphens.");
  }
  const dir = join(process.cwd(), appName);
  if (existsSync(dir)) {
    throw new Error("Project directory already exists. Choose a new name.");
  }
  if (spa) {
    const [major, minor] = process.versions.node.split(".").map(Number);
    if (!((major === 22 && minor >= 12) || major === 24 || major === 26)) {
      throw new Error("Vite + React requires Node 22.12+ (22.x), 24.x or 26.x LTS.");
    }
  }

  // ── Step 2: Clavex connection ─────────────────────────────────────────────

  console.log();
  console.log(chalk.dim("  Find these values in your Clavex admin dashboard → Settings → API.\n"));

  const clavexUrl = await input({
    message: "Clavex base URL",
    default: "https://id.example.com",
    validate: (v) => {
      if (spa) return validateEndpoint(v);
      try { new URL(v); return true; } catch { return "Enter a valid URL (e.g. https://id.example.com)"; }
    },
    transformer: (v) => v.replace(/\/$/, ""),
  });

  const issuer = spa ? await input({
    message: "Exact tenant OIDC issuer URL",
    validate: (v) => v.startsWith("https://") ? validateEndpoint(v) : "Clavex RP logout requires an HTTPS issuer",
  }) : "";

  const orgId = await input({
    message: "Org ID (UUID)",
    validate: (v) =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v.trim())
        ? true
        : "Enter a valid UUID (e.g. 3fa85f64-5717-4562-b3fc-2c963f66afa6)",
  });

  console.log();
  console.log(chalk.dim("  Your admin API key is used once to register the OIDC client.\n  It will NOT be stored in the generated project.\n"));

  const adminToken = await password({
    message: "Admin API key or JWT",
    validate: (v) => (v.trim().length > 0 ? true : "Token is required"),
  });

  // ── Step 3: Register OIDC client ──────────────────────────────────────────

  const appUrl = spa ? "https://localhost:3000" : "http://localhost:3000";
  const spinner = ora("Registering OIDC client with Clavex…").start();

  let creds: Credentials;

  try {
    const baseUrl = clavexUrl.replace(/\/$/, "");
    const res = await fetch(
      `${baseUrl}/api/v1/organizations/${orgId}/${spa ? "clients" : "quick-register"}`,
      {
        method: "POST",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          ...(adminToken.trim().startsWith("clv_")
            ? { "X-API-Key": adminToken.trim() }
            : { Authorization: `Bearer ${adminToken.trim()}` }),
        },
        body: JSON.stringify(spa ? {
          name: appName, is_public: true,
          redirect_uris: [appUrl + "/callback"], post_logout_redirect_uris: [issuer.replace(/\/$/, "") + "/account/login"],
          grant_types: ["authorization_code"], response_types: ["code"],
        } : { app_url: appUrl, app_name: appName }),
      },
    );

    if (!res.ok) {
      const body = await res.text().catch(() => String(res.status));
      spinner.fail(`Registration failed (HTTP ${res.status}): ${body}`);
      process.exit(1);
    }

    if (spa) {
      const data = await res.json() as { client?: { client_id?: string }; client_secret?: unknown };
      const id = data.client?.client_id;
      if (!id || !/^[a-zA-Z0-9_-]+$/.test(id) || data.client_secret != null) {
        throw new Error("Expected a public client registration without a secret");
      }
      creds = { clientId: id, clientSecret: "", issuer };
    } else {
      const data = await res.json() as { client_id: string; client_secret: string; issuer: string };
      creds = { clientId: data.client_id, clientSecret: data.client_secret, issuer: data.issuer };
    }
    spinner.succeed(`OIDC client registered  ${chalk.dim(`client_id=${creds.clientId}`)}`);
  } catch (err) {
    spinner.fail(`Network error: ${String(err)}`);
    process.exit(1);
  }

  // ── Step 4: Scaffold project ──────────────────────────────────────────────

  const scaffoldSpinner = ora("Scaffolding project…").start();
  mkdirSync(dir, { recursive: true });

  const vars: ProjectVars = { appName, framework, creds };
  if (framework === "nextjs-app") scaffoldNextjsApp(dir, vars);
  else if (framework === "nextjs-pages") scaffoldNextjsPages(dir, vars);
  else scaffoldViteReact(dir, vars);

  scaffoldSpinner.succeed("Project scaffolded");

  // ── Step 5: Done ──────────────────────────────────────────────────────────

  console.log();
  console.log(chalk.bold.green("  Done!") + "  Your app is ready.\n");
  console.log(`  ${chalk.dim("$")} cd ${appName}`);
  console.log(`  ${chalk.dim("$")} npm install`);
  console.log(`  ${chalk.dim("$")} npm run dev`);
  console.log();
  console.log(chalk.dim(`  Registered redirect URIs:`));
  console.log(chalk.dim(`    ${appUrl}/callback`));
  if (spa) {
    console.log("  Before dev or preview, place a trusted localhost certificate in .certs/localhost.pem");
    console.log("  and its private key in .certs/localhost-key.pem. Never commit these files.");
    return;
  }
  console.log(chalk.dim(`    ${appUrl}/api/auth/callback`));
  console.log(chalk.dim(`    ${appUrl}/auth/callback`));
  console.log();
  console.log(chalk.yellow("  ⚠  The client secret is in .env.local — add .env.local to .gitignore!"));
  console.log();
}

main().catch((err: unknown) => {
  console.error(chalk.red("\n  Error:"), err instanceof Error ? err.message : String(err));
  process.exit(1);
});
