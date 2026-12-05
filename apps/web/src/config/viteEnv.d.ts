/// <reference types="vite/client" />

// The VITE_ variables the web app reads, all through config/env.ts. Set them in the repo-root .env (see .env.example).
interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
