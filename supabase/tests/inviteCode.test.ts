// @vitest-environment node
// The app tidies typed invite codes with normalizeInviteCode() before calling
// the server, and the server tidies them again with private.normalize_invite_code().
// The two must agree, or a code that looks right in the app won't be found.
import { beforeAll, describe, expect, it } from 'vitest';
import { normalizeInviteCode } from '../../src/lib/inviteCode';
import { createTestDb, type TestDb } from './harness';

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
}, 30_000);

async function sqlNormalize(raw: string | null): Promise<string> {
  const [row] = await t.admin<{ c: string }>('select private.normalize_invite_code($1) as c', [raw]);
  return row!.c;
}

// Plain typed codes: everything a person might type in the code box.
const TYPED = [
  '7KQ2-M9XD-4HPT',
  '7kq2-m9xd-4hpt',
  '7KQ2M9XD4HPT',
  '7kq2 m9xd 4hpt',
  '  \n7KQ2-M9XD-4HPT\r\n ',
  '7KQ2.M9XD_4HPT',
  'BOOK-CIUB-2O26',
  'book-club-2026',
  'LLLL-IIII-OOOO',
  'uuuu-UUUU-vvvv',
  'ilou ILOU ilou',
  '0123-4567-89AB',
  'CDEF-GHJK-MNPQ',
  'RSTV-WXYZ-0000',
];

describe('normalizeInviteCode agrees with private.normalize_invite_code', () => {
  it.each(TYPED)('for %j', async (raw) => {
    const js = normalizeInviteCode(raw);
    expect(js).not.toBeNull();
    expect(await sqlNormalize(raw)).toBe(js);
  });

  it('the server leaves the app’s output unchanged, so a code the app accepts is the code looked up', async () => {
    const inputs = [
      ...TYPED,
      'https://bragboard.app/?join=7kq2-m9xd-4hpt',
      'Join X https://x.app/?join=B00K-C1VB-2026',
    ];
    for (const raw of inputs) {
      const js = normalizeInviteCode(raw);
      if (js === null) continue;
      expect(await sqlNormalize(js)).toBe(js);
    }
  });

  it('every real invite code survives both unchanged', async () => {
    for (let i = 0; i < 50; i++) {
      const [row] = await t.admin<{ c: string }>('select private.new_invite_code() as c');
      const code = row!.c;
      expect(normalizeInviteCode(code)).toBe(code);
      expect(await sqlNormalize(code)).toBe(code);
      expect(await sqlNormalize(code.toLowerCase().replace(/-/g, ' '))).toBe(code);
    }
  });

  it('junk the app refuses never turns into a valid code on the server', async () => {
    const junk = ['', '   ', 'hello there', '7KQ2-M9XD-4HP', '🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩'];
    for (const raw of junk) {
      expect(normalizeInviteCode(raw)).toBeNull();
      expect(await sqlNormalize(raw)).toBeNull();
    }
    expect(await sqlNormalize(null)).toBeNull();
  });

  // Bug: the SQL function keeps the first 12 characters of anything longer,
  // so '7KQ2-M9XD-4HPTX' or a whole paragraph starting with a code joins the
  // group, while the app says the same text isn't a code.
  it('the server refuses text that is too long instead of cutting it to 12 characters', async () => {
    for (const raw of [
      '7KQ2-M9XD-4HPTX',
      '7KQ2-M9XD-4HPT and some more text',
      'A'.repeat(5000),
      "'; drop table groups; --",
    ]) {
      expect(normalizeInviteCode(raw)).toBeNull();
      expect(await sqlNormalize(raw)).toBeNull();
    }
  });

  // Non-ASCII letters that upper-case to ASCII ('ß' → 'SS', dotless 'ı' → 'I')
  // must be dropped on both sides, not turned into code characters.
  it('agrees on non-ASCII letters too', async () => {
    for (const raw of [
      'ııı1-1111-1111',
      'ßßßß-ßßßß-ßßßß',
      'ſſſſ-ſſſſ-ſſſſ',
      '1111-1111-1111ß',
      '７ＫＱ２-Ｍ９ＸＤ-４ＨＰＴ',
    ]) {
      const js = normalizeInviteCode(raw);
      const sql = await sqlNormalize(raw);
      if (js === null) expect(sql).toBeNull();
      else expect(sql).toBe(js);
    }
  });
});
