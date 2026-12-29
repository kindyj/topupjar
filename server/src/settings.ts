import { posix } from 'node:path';

import { z } from 'zod';

const PORT_RULE = 'PORT must be a whole number, 0 to 65535';
const PUBLIC_URL_RULE = 'PUBLIC_URL must be an http or https address, such as https://example.com';
const VISITOR_HEADER_RULE = 'VISITOR_HEADER must be the name of one request header';
const BACKUP_CONTAINER_URL_RULE =
  'BACKUP_CONTAINER_URL must be the address of an Azure Storage container, such as https://account.blob.core.windows.net/backups';

const settingsSchema = z.object({
  HOST: z.string().min(1).default('127.0.0.1'),
  // Checked as text first: Number('') is 0, which would listen on a random port.
  PORT: z
    .string()
    .regex(/^\d+$/, PORT_RULE)
    .transform(Number)
    .pipe(z.number().max(65535, PORT_RULE))
    .default(3000),
  /** The folder for everything the server writes. A relative path is from the repository root. */
  DATA_DIR: z.string().min(1).default('data'),
  DATABASE_PATH: z.string().min(1).optional(),
  /** Where people open the site. Links in mail start with it. */
  PUBLIC_URL: z
    .string()
    .regex(/^https?:\/\/[^\s?#]+$/, PUBLIC_URL_RULE)
    .transform((address) => address.replace(/\/$/, ''))
    .default('http://127.0.0.1:3000'),
  /** The header in which the proxy in front of the server names the visitor's address. */
  VISITOR_HEADER: z
    .string()
    .regex(/^[A-Za-z0-9-]+$/, VISITOR_HEADER_RULE)
    .optional(),
  /** Where a copy of the database goes once a day. Without it there are no backups. */
  BACKUP_CONTAINER_URL: z
    .string()
    .regex(
      /^https:\/\/[a-z0-9]{3,24}\.blob\.core\.windows\.net\/[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/,
      BACKUP_CONTAINER_URL_RULE,
    )
    .optional(),
  /** Azure sets these two itself for a web app with a managed identity. The header is secret. */
  IDENTITY_ENDPOINT: z.string().optional(),
  IDENTITY_HEADER: z.string().optional(),
});

export interface Settings {
  host: string;
  port: number;
  data_dir: string;
  database_path: string;
  public_url: string;
  visitor_header: string | undefined;
  backup_container_url: string | undefined;
  identity_endpoint: string | undefined;
  identity_header: string | undefined;
}

/** What could not be read, in words for whoever starts the server. It never holds a setting's value. */
export class SettingsError extends Error {}

/** Reads the settings from the environment, or throws naming each one that is wrong. */
export function parseSettings(environment: Record<string, string | undefined>): Settings {
  const parsed = settingsSchema.safeParse(withoutEmpty(environment));
  if (!parsed.success) {
    throw new SettingsError(parsed.error.issues.map(({ message }) => message).join('\n'));
  }
  const { HOST, PORT, DATA_DIR, DATABASE_PATH, PUBLIC_URL, VISITOR_HEADER } = parsed.data;
  const { BACKUP_CONTAINER_URL, IDENTITY_ENDPOINT, IDENTITY_HEADER } = parsed.data;
  return {
    host: HOST,
    port: PORT,
    data_dir: DATA_DIR,
    database_path: DATABASE_PATH ?? posix.join(DATA_DIR, 'topupjar.db'),
    public_url: PUBLIC_URL,
    visitor_header: VISITOR_HEADER,
    backup_container_url: BACKUP_CONTAINER_URL,
    identity_endpoint: IDENTITY_ENDPOINT,
    identity_header: IDENTITY_HEADER,
  };
}

/** A setting given as nothing, as a host's settings page may leave it, counts as not set. */
function withoutEmpty(environment: Record<string, string | undefined>) {
  return Object.fromEntries(Object.entries(environment).filter(([, value]) => value !== ''));
}
