// The ID a person sees on their profile and can quote to support (会員番号). It must be UNIQUE, so support can go
// straight to the account (to check missing stamps or a bug).
//
// It counts up from 1000-0000 in sign-up order, whatever way the account was made (email, passkey, Google, LINE):
// one database sequence (1, 2, 3 ...) plus 9,999,999, written with 8 digits (2026-12-07, user; it was scrambled before).
// It is NOT a secret and grants nothing: never use it for login or access checks.
//
// The database computes it as the column default (see migration 0086 and `users.publicId`); the same arithmetic
// lives here for the in-memory test stores. Keep the three in step.
export const PUBLIC_ID_START = 10_000_000;

export function publicIdFor(sequence: number): string {
  return String(PUBLIC_ID_START - 1 + sequence);
}
