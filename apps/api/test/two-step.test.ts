import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, it } from 'node:test';

import { account, db, eq, queryClient, session, twoFactor, user } from '@pm/db';

import { createAuth } from '../src/auth/auth.instance';
import { env } from '../src/env';

/*
 * Two-step sign-in against the real database, through the same handler the
 * API mounts. Only what Google and Firebase would answer is faked.
 */

const BASE = `${env.BETTER_AUTH_URL}/api/auth`;
const TWO_STEP = `${env.WEB_URL}/login/two-step`;

const run = randomUUID();
const email = `two-step-${run}@raoly.test`;
const googleId = `google-${run}`;
const phoneUid = `phone-${run}`;

const auth = createAuth({
  firebaseAdminAuth: {
    verifyIdToken: () =>
      Promise.resolve({ uid: phoneUid, phone_number: '+23050000000', firebase: {} }),
  } as unknown as Parameters<typeof createAuth>[0]['firebaseAdminAuth'],
});

/** A browser: keeps cookies, and drops the ones the server expires. */
class Browser {
  readonly cookies = new Map<string, string>();

  async send(path: string, body?: unknown): Promise<Response> {
    const res = await auth.handler(
      new Request(path.startsWith('http') ? path : `${BASE}${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: {
          origin: env.WEB_URL,
          'content-type': 'application/json',
          cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
    );
    for (const line of res.headers.getSetCookie()) {
      const [pair = '', ...attributes] = line.split(';');
      const at = pair.indexOf('=');
      const [name, value] = [pair.slice(0, at), pair.slice(at + 1)];
      const expired = attributes.some((a) => a.trim().toLowerCase() === 'max-age=0');
      if (expired || value === '') this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    return res;
  }

  async google(): Promise<Response> {
    const start = await this.send('/sign-in/social', {
      provider: 'google',
      callbackURL: `${env.WEB_URL}/`,
      newUserCallbackURL: `${env.WEB_URL}/welcome`,
    });
    const { url } = (await start.json()) as { url: string };
    const state = new URL(url).searchParams.get('state') ?? '';
    return this.send(`/callback/google?code=test&state=${encodeURIComponent(state)}`);
  }

  phone() {
    return this.send('/firebase-auth/sign-in-with-phone', { idToken: 'test' });
  }

  async signedIn(): Promise<boolean> {
    const res = await this.send('/get-session');
    return (await res.json()) !== null;
  }
}

const base64url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

/** The code an authenticator app shows for `secret` (RFC 6238), `steps` periods from now. */
function totp(secret: string, steps = 0): string {
  let bits = '';
  for (const c of secret.replace(/=+$/, '')) {
    bits += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0');
  }
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + steps));
  const digest = createHmac('sha1', key).update(counter).digest();
  const offset = (digest.at(-1) ?? 0) & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** Six digits that no nearby period would accept. */
function wrongCode(secret: string): string {
  const near = [-2, -1, 0, 1, 2].map((s) => totp(secret, s));
  return ['000000', '111111', '222222', '333333', '444444', '555555'].find(
    (c) => !near.includes(c),
  ) as string;
}

const sessionsOf = (id: string) =>
  db.select({ id: session.id }).from(session).where(eq(session.userId, id));

describe('two-step sign-in', () => {
  const realFetch = globalThis.fetch;
  let userId = '';
  let secret = '';
  let backupCodes: string[] = [];

  before(() => {
    globalThis.fetch = (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (!url.startsWith('https://oauth2.googleapis.com/token')) return realFetch(input, init);
      const now = Math.floor(Date.now() / 1000);
      const idToken = [
        base64url({ alg: 'RS256', typ: 'JWT' }),
        base64url({
          iss: 'https://accounts.google.com',
          aud: env.GOOGLE_CLIENT_ID,
          sub: googleId,
          email,
          email_verified: true,
          name: 'Two Step',
          iat: now,
          exp: now + 3600,
        }),
        'signature',
      ].join('.');
      return Promise.resolve(
        Response.json({ access_token: 'test', id_token: idToken, expires_in: 3600 }),
      );
    };
  });

  after(async () => {
    globalThis.fetch = realFetch;
    await db.delete(user).where(eq(user.email, email));
    await queryClient.end();
  });

  // Each test starts from two-step sign-in on, no lock and no open session.
  beforeEach(async () => {
    await db.delete(user).where(eq(user.email, email));
    const browser = new Browser();
    const res = await browser.google();
    assert.equal(res.headers.get('location'), `${env.WEB_URL}/welcome`, 'a new account: setup');
    assert.ok(await browser.signedIn());

    const row = (await db.select({ id: user.id }).from(user).where(eq(user.email, email))).at(0);
    assert.ok(row);
    userId = row.id;
    await db
      .insert(account)
      .values({ userId, providerId: 'firebase', accountId: phoneUid, updatedAt: new Date() });

    const enabled = (await (await browser.send('/two-factor/enable', {})).json()) as {
      totpURI: string;
      backupCodes: string[];
    };
    secret = new URL(enabled.totpURI).searchParams.get('secret') ?? '';
    backupCodes = enabled.backupCodes;
    const verified = await browser.send('/two-factor/verify-totp', { code: totp(secret) });
    assert.equal(verified.status, 200);
    assert.ok(await browser.signedIn(), 'turning it on keeps this session');
    await db.delete(session).where(eq(session.userId, userId));
  });

  it('is off until a first code is given', async () => {
    await db.delete(twoFactor).where(eq(twoFactor.userId, userId));
    await db.update(user).set({ twoFactorEnabled: false }).where(eq(user.id, userId));
    const browser = new Browser();
    await browser.google();
    await browser.send('/two-factor/enable', {});
    const next = new Browser();
    assert.equal((await next.google()).headers.get('location'), `${env.WEB_URL}/`);
    assert.ok(await next.signedIn());
  });

  it('Google sign-in stops at the code, then opens a session', async () => {
    const browser = new Browser();
    const res = await browser.google();
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('location'), TWO_STEP);
    // Nothing usable on the wire: neither the session nor its cached copy.
    for (const line of res.headers.getSetCookie()) {
      if (line.includes('session_')) assert.match(line, /=;.*Max-Age=0/i);
    }
    assert.equal(await browser.signedIn(), false);
    assert.equal((await sessionsOf(userId)).length, 0);

    const wrong = await browser.send('/two-factor/verify-totp', { code: wrongCode(secret) });
    assert.equal(wrong.status, 401);
    assert.equal(await browser.signedIn(), false);

    const right = await browser.send('/two-factor/verify-totp', { code: totp(secret) });
    assert.equal(right.status, 200);
    assert.ok(await browser.signedIn());
  });

  it('phone sign-in stops at the code too, without the session token', async () => {
    const browser = new Browser();
    const res = await browser.phone();
    const body = (await res.json()) as Record<string, unknown>;
    assert.equal(body.twoFactorRedirect, true);
    assert.equal('session' in body || 'token' in body, false);
    assert.equal(await browser.signedIn(), false);
    await browser.send('/two-factor/verify-totp', { code: totp(secret) });
    assert.ok(await browser.signedIn());
  });

  it('a code is no use without signing in first', async () => {
    const browser = new Browser();
    const res = await browser.send('/two-factor/verify-totp', { code: totp(secret) });
    assert.equal(res.status, 401);
    assert.equal(await browser.signedIn(), false);
  });

  it('a backup code works once', async () => {
    const [code] = backupCodes;
    const first = new Browser();
    await first.google();
    assert.equal((await first.send('/two-factor/verify-backup-code', { code })).status, 200);
    assert.ok(await first.signedIn());

    const second = new Browser();
    await second.google();
    assert.equal((await second.send('/two-factor/verify-backup-code', { code })).status, 401);
    assert.equal(await second.signedIn(), false);
  });

  it('a trusted device skips the code, and only that one', async () => {
    const browser = new Browser();
    await browser.google();
    await browser.send('/two-factor/verify-totp', { code: totp(secret), trustDevice: true });
    await browser.send('/sign-out', {});
    assert.equal(await browser.signedIn(), false);
    assert.equal((await browser.google()).headers.get('location'), `${env.WEB_URL}/`);
    assert.ok(await browser.signedIn());
    assert.equal((await new Browser().google()).headers.get('location'), TWO_STEP);
  });

  it('five wrong codes end the challenge, ten lock the account', async () => {
    const wrong = { code: wrongCode(secret) };
    const statuses: number[] = [];
    for (let challenge = 0; challenge < 2; challenge++) {
      const browser = new Browser();
      await browser.google();
      for (let i = 0; i < 5; i++) {
        statuses.push((await browser.send('/two-factor/verify-totp', wrong)).status);
      }
      const spent = await browser.send('/two-factor/verify-totp', { code: totp(secret) });
      assert.notEqual(spent.status, 200, 'a right code after five wrong ones');
    }
    assert.deepEqual(statuses, Array(10).fill(401));

    const browser = new Browser();
    await browser.google();
    const locked = await browser.send('/two-factor/verify-totp', { code: totp(secret) });
    assert.equal(locked.status, 429);
    assert.equal(await browser.signedIn(), false);
  });

  describe('signed in', () => {
    let browser: Browser;
    beforeEach(async () => {
      browser = new Browser();
      await browser.google();
      await browser.send('/two-factor/verify-totp', { code: totp(secret), trustDevice: true });
      assert.ok(await browser.signedIn());
    });

    it('saving the profile does not ask for a code', async () => {
      assert.equal((await browser.send('/update-user', { name: 'Renamed' })).status, 200);
      assert.ok(await browser.signedIn());
    });

    it('turning it off or making new backup codes takes a code', async () => {
      for (const path of ['/two-factor/disable', '/two-factor/generate-backup-codes']) {
        assert.equal((await browser.send(path, {})).status, 400);
        assert.equal((await browser.send(path, { code: wrongCode(secret) })).status, 401);
      }
      const made = await browser.send('/two-factor/generate-backup-codes', { code: totp(secret) });
      const fresh = ((await made.json()) as { backupCodes: string[] }).backupCodes;
      assert.equal(fresh.length, 10);

      // The old backup codes stopped working; a new one turns it off.
      const old = await browser.send('/two-factor/disable', { code: backupCodes[1] });
      assert.equal(old.status, 401);
      assert.equal((await browser.send('/two-factor/disable', { code: fresh[0] })).status, 200);
      assert.ok(await browser.signedIn());
      assert.equal((await new Browser().google()).headers.get('location'), `${env.WEB_URL}/`);
    });

    it('an open session cannot guess codes without limit', async () => {
      const direct = await browser.send('/two-factor/verify-totp', { code: totp(secret) });
      assert.equal(direct.status, 400);
      for (let i = 0; i < 10; i++) {
        await browser.send('/two-factor/disable', { code: wrongCode(secret) });
      }
      const locked = await browser.send('/two-factor/disable', { code: totp(secret) });
      assert.equal(locked.status, 429);
    });

    it('never shows the secret again', async () => {
      assert.equal((await browser.send('/two-factor/get-totp-uri', {})).status, 404);
      assert.notEqual((await browser.send('/two-factor/enable', {})).status, 200);
      const res = await browser.send('/get-session');
      assert.doesNotMatch(await res.text(), /secret|backupCodes/i);
    });
  });
});
