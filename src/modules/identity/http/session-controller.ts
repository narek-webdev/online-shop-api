import { bearer, unauthorized } from './bearer.js';
import type { RequestHandler } from 'express';
import { z } from 'zod';
import { problem } from '../../../shared/http/problem.js';
import { link, mediaType } from '../../../shared/http/representation.js';
import type { IssueTokens } from '../application/issue-tokens.js';
import type { RevokeSession } from '../application/revoke-session.js';
import { InvalidGrant } from '../domain/session.js';

const grant = z.discriminatedUnion('grant_type', [
  z.strictObject({
    grant_type: z.literal('credentials'),
    email: z.string().trim().max(254).pipe(z.email()),
    password: z.string().min(1).max(128),
  }),
  z.strictObject({
    grant_type: z.literal('refresh_token'),
    refresh_token: z.string().min(1).max(8192),
  }),
]);

export class SessionController {
  constructor(
    private readonly issueTokens: IssueTokens,
    private readonly revokeSession: RevokeSession,
  ) {}

  issue: RequestHandler = async (req, res) => {
    if (!req.is('application/json')) {
      return problem(res, 415, 'unsupported-content', 'Expected application/json.');
    }
    const input = grant.parse(req.body);
    try {
      const pair = await this.issueTokens.execute(input.grant_type === 'credentials'
        ? { email: input.email, password: input.password }
        : { refreshToken: input.refresh_token });
      res.type(mediaType).json({
        data: {
          access_token: pair.accessToken,
          refresh_token: pair.refreshToken,
          token_type: 'Bearer',
          expires_in: pair.expiresIn,
          refresh_expires_in: pair.refreshExpiresIn,
        },
        links: [link('profile', '/users/me')],
        actions: [{
          rel: 'revoke-token', href: '/api/v1/auth/tokens/current', method: 'DELETE',
          content_type: null, fields: [], headers: [],
        }],
      });
    } catch (error) {
      if (!(error instanceof InvalidGrant)) throw error;
      problem(res, 400, 'invalid-grant', 'Invalid credentials or refresh token.');
    }
  };

  revoke: RequestHandler = async (req, res) => {
    const token = bearer(req.get('Authorization'));
    if (!token || !await this.revokeSession.execute(token)) return unauthorized(res);
    res.status(204).end();
  };
}
