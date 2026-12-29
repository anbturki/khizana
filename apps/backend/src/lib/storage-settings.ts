import { blankAsUnset, loadEnv } from "@anbase/env";
import {
  localDirectoryStore,
  type StorageAdapter,
  s3CompatibleStore,
  type WritableObjectStore,
} from "@anbase/storage";
import { STORAGE_PROVIDERS, type StorageProvider } from "@khizana/settings";
import { z } from "zod";

type Env = Record<string, string | undefined>;

export interface S3EnvKeys {
  readonly bucket: string;
  readonly endpoint: string;
  readonly region: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
}

const FILE_S3_KEYS = {
  bucket: "S3_BUCKET",
  endpoint: "S3_ENDPOINT",
  region: "S3_REGION",
  accessKeyId: "S3_ACCESS_KEY_ID",
  secretAccessKey: "S3_SECRET_ACCESS_KEY",
} as const satisfies S3EnvKeys;

const DEFAULT_REGION = "auto";
const DEFAULT_DIRECTORY = "./data/files";

const ADAPTER_OF = {
  local: "local-directory",
  s3: "s3-compatible",
} as const satisfies Record<StorageProvider, StorageAdapter>;

const fileStoreEnvSchema = z.object({
  STORAGE_PROVIDER: blankAsUnset(z.enum(STORAGE_PROVIDERS)),
  STORAGE_DIR: blankAsUnset(z.string()),
});

export function s3StoreFromEnv(keys: S3EnvKeys, env: Env = process.env): WritableObjectStore {
  const required = z.string("Required for S3 storage.").min(1, "Required for S3 storage.");
  const schema = z.object({
    [keys.bucket]: required,
    [keys.endpoint]: required,
    [keys.region]: blankAsUnset(z.string()),
    [keys.accessKeyId]: required,
    [keys.secretAccessKey]: required,
  });
  const parsed = loadEnv(schema, env);
  return s3CompatibleStore({
    bucket: String(parsed[keys.bucket]),
    endpoint: String(parsed[keys.endpoint]),
    region: parsed[keys.region] ?? DEFAULT_REGION,
    accessKeyId: String(parsed[keys.accessKeyId]),
    secretAccessKey: String(parsed[keys.secretAccessKey]),
  });
}

/** Where uploaded files go: a folder on this machine unless S3 is named. */
export function fileStoreFromEnv(env: Env = process.env): WritableObjectStore {
  const { STORAGE_PROVIDER, STORAGE_DIR } = loadEnv(fileStoreEnvSchema, env);
  if (STORAGE_PROVIDER === "s3") return s3StoreFromEnv(FILE_S3_KEYS, env);
  return localDirectoryStore(STORAGE_DIR ?? DEFAULT_DIRECTORY);
}

export function fileStoreAdapter(env: Env = process.env): StorageAdapter {
  return ADAPTER_OF[loadEnv(fileStoreEnvSchema, env).STORAGE_PROVIDER ?? "local"];
}
