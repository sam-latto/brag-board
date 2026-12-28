// Runs the real migrations in an in-memory Postgres (PGlite) with a small
// stand-in for Supabase's auth and storage schemas, so Row Level Security can
// be tested without Docker or a hosted project.
import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const MIGRATIONS = join(process.cwd(), 'supabase', 'migrations');

// The parts of Supabase the migrations rely on.
const SUPABASE_STANDIN = `
  create role anon nologin;
  create role authenticated nologin;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  -- Like Supabase: new functions in public are executable by anon and authenticated
  -- directly, so "revoke ... from public" alone doesn't lock them.
  alter default privileges in schema public grant all on functions to anon, authenticated;

  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;

  create schema storage;
  create table storage.buckets (
    id text primary key, name text, public boolean,
    file_size_limit bigint, allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id),
    name text not null,
    owner uuid default auth.uid(),
    metadata jsonb
  );
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1 : array_length(string_to_array(name, '/'), 1) - 1] $$;
  grant usage on schema storage to authenticated;
  grant select, insert, update, delete on storage.objects to authenticated;
`;

export interface TestDb {
  db: PGlite;
  /** Creates an auth user (as the database owner) and returns their id. */
  createUser(): Promise<string>;
  /** Runs a query as a signed-in user, or as signed out when userId is null. */
  as<T = Record<string, unknown>>(userId: string | null, sql: string, params?: unknown[]): Promise<T[]>;
  /** Runs a query as the database owner, bypassing Row Level Security. */
  admin<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}

export const migrationSql = (file: string) => readFileSync(join(MIGRATIONS, file), 'utf8');

// Building a database takes seconds and copying one is much faster, so each test
// file builds it once and every test gets its own copy of that untouched snapshot.
const snapshots = new Map<string | undefined, Promise<Blob>>();

async function buildSnapshot(before?: string): Promise<Blob> {
  const db = new PGlite();
  await db.exec(SUPABASE_STANDIN);
  for (const file of readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith('.sql') && (before === undefined || f < before))
    .sort()) {
    await db.exec(migrationSql(file));
  }
  const snapshot = await db.dumpDataDir('none');
  await db.close();
  return snapshot;
}

/** A new database with every migration applied, or only those before the file `before`. */
export async function createTestDb({ before }: { before?: string } = {}): Promise<TestDb> {
  const snapshot = snapshots.get(before) ?? buildSnapshot(before);
  snapshots.set(before, snapshot);
  const db = await PGlite.create({ loadDataDir: await snapshot });

  async function as<T>(userId: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
    return db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId ?? '']);
      await tx.exec(`set local role ${userId ? 'authenticated' : 'anon'}`);
      const result = await tx.query<T>(sql, params);
      return result.rows;
    });
  }

  return {
    db,
    as,
    async admin<T>(sql: string, params: unknown[] = []) {
      return (await db.query<T>(sql, params)).rows;
    },
    async createUser() {
      const id = crypto.randomUUID();
      await db.query('insert into auth.users (id) values ($1)', [id]);
      return id;
    },
  };
}
