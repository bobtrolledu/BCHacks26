import "server-only";
import { parseEnv, serverEnvSchema, type ServerEnv } from "./schema";

/** Returns validated server-only env vars. Importing this from client code fails the build. */
export function getServerEnv(): ServerEnv {
  return parseEnv(serverEnvSchema, process.env);
}
