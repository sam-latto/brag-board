// @vitest-environment node
// Row Level Security must be on for every table in public, including
// ones added by later migrations.
import { expect, it } from 'vitest';
import { createTestDb } from './harness';

it('every table has Row Level Security on', async () => {
  const t = await createTestDb();
  const tables = await t.admin<{ name: string; rls: boolean }>(
    `select n.nspname || '.' || c.relname as name, c.relrowsecurity as rls
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where c.relkind = 'r' and n.nspname = 'public'
     order by 1`,
  );
  expect(tables.map((r) => r.name)).toEqual(
    expect.arrayContaining(['public.hidden_suggestions', 'public.suggested_games']),
  );
  expect(tables.filter((r) => !r.rls).map((r) => r.name)).toEqual([]);
}, 30_000);
