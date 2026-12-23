import { config, InputError } from "./config.js";
import { createFetchHandler, healthResponse } from "./web.js";

export interface WorkerEnv {
  IMGBED_URL?: string;
  IMGBED_TOKEN?: string;
  IMGBED_PREFIX?: string;
  IMGBED_SCOPES?: string;
  IMGBED_CHANNEL?: string;
  IMGBED_LOCAL_DIR?: string;
  MCP_API_KEY?: string;
  [key: string]: unknown;
}

const ENV_KEYS = [
  "IMGBED_URL",
  "IMGBED_TOKEN",
  "IMGBED_PREFIX",
  "IMGBED_SCOPES",
  "IMGBED_CHANNEL",
  "IMGBED_LOCAL_DIR",
  "MCP_API_KEY",
] as const;

function toEnvRecord(env: WorkerEnv): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = { MCP_TRANSPORT: "http" };
  for (const key of ENV_KEYS) {
    const value = env[key];
    if (typeof value === "string" && value !== "") {
      out[key] = value;
    }
  }
  return out;
}

export function createWorker(request?: typeof fetch) {
  const fetchFn: typeof fetch = request ?? ((input, init) => fetch(input, init));
  return {
    async fetch(req: Request, env: WorkerEnv): Promise<Response> {
      const url = new URL(req.url);
      if (url.pathname === "/healthz" && !url.search) {
        return healthResponse(req.method);
      }
      let cfg;
      try {
        cfg = config(toEnvRecord(env));
      } catch (err) {
        console.error(
          "ImgBed MCP Worker configuration error:",
          err instanceof InputError ? err.message : "invalid configuration",
        );
        return new Response(null, {
          status: 500,
          headers: { "Cache-Control": "no-store" },
        });
      }
      return createFetchHandler(cfg, fetchFn)(req);
    },
  };
}

export default createWorker();
