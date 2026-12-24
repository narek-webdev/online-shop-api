import type { CloseAccount } from '../application/close-account.js';
import { createHash } from 'node:crypto';
import type { UpdateProfile } from '../application/update-profile.js';
import type { GetCurrentUser } from '../application/get-current-user.js';
import type { UserProfile } from '../domain/user.js';
import { bearer, unauthorized } from './bearer.js';
import type { Request, RequestHandler, Response } from 'express';
import { z } from 'zod';
import type { RegisterUser } from '../application/register-user.js';
import { EmailConflict, RegistrationConflict } from '../domain/user.js';
import { link, mediaType } from '../../../shared/http/representation.js';
import { problem } from '../../../shared/http/problem.js';

const name = z.string().trim().min(1).max(120);
const fields = z.strictObject({
  name,
  surname: name,
  email: z.string().trim().max(254).pipe(z.email()),
});
const patch = fields.partial().refine(value => Object.keys(value).length > 0);
const registration = fields.extend({
  password: z.string().min(12).max(128),
});

function represent(user: UserProfile) {
  return {
    data: {
      id: user.id, name: user.name, surname: user.surname, email: user.email,
      created_at: user.createdAt, updated_at: user.updatedAt,
    },
    links: [link('self', '/users/me')] as const,
    actions: [],
  };
}

function profileTag(profile: ReturnType<typeof represent>) {
  return '"' + createHash('sha256').update(JSON.stringify(profile)).digest('base64url') + '"';
}

function stale(res: Response) {
  return problem(res, 412, 'stale-profile', 'Reload your profile before making changes.');
}

export class UserController {
  constructor(
    private readonly registerUser: RegisterUser,
    private readonly getCurrentUser: GetCurrentUser,
    private readonly updateProfile: UpdateProfile,
    private readonly closeAccount: CloseAccount,
  ) {}

  current: RequestHandler = async (req, res) => {
    const token = bearer(req.get('Authorization'));
    const user = token && await this.getCurrentUser.execute(token);
    if (!user) return unauthorized(res);
    const profile = represent(user);
    res.set('ETag', profileTag(profile)).type(mediaType).json(profile);
  };

  private async writableProfile(req: Request, res: Response) {
    const token = bearer(req.get('Authorization'));
    if (!token) return unauthorized(res);
    const current = await this.getCurrentUser.execute(token);
    if (!current) return unauthorized(res);
    const expected = req.get('If-Match');
    if (expected === undefined) {
      return problem(res, 428, 'precondition-required', 'Supply the ETag from GET /users/me in If-Match.');
    }
    if (expected !== profileTag(represent(current))) return stale(res);
    return { current, token };
  }

  close: RequestHandler = async (req, res) => {
    const profile = await this.writableProfile(req, res);
    if (!profile) return;
    const result = await this.closeAccount.execute(profile.current, profile.token);
    switch (result) {
      case 'unauthorized': return unauthorized(res);
      case 'stale': return stale(res);
      case 'active-shop':
        return problem(res, 409, 'active-shop', 'Deactivate your active shops before closing your account.');
      case 'outstanding-order':
        return problem(res, 409, 'outstanding-order', 'Resolve outstanding purchases or sales first.');
      case 'closed':
        res.status(204).end();
    }
  };

  update: RequestHandler = async (req, res) => {
    const profileToEdit = await this.writableProfile(req, res);
    if (!profileToEdit) return;
    const { current, token } = profileToEdit;
    if (!req.is('application/merge-patch+json')) {
      return problem(res, 415, 'unsupported-content', 'Expected application/merge-patch+json.');
    }
    try {
      const updated = await this.updateProfile.execute(current, patch.parse(req.body), token);
      if (!updated) {
        if (!await this.getCurrentUser.execute(token)) return unauthorized(res);
        return stale(res);
      }
      const profile = represent(updated);
      res.set('ETag', profileTag(profile)).type(mediaType).json(profile);
    } catch (error) {
      if (!(error instanceof EmailConflict)) throw error;
      problem(res, 409, 'email-conflict', 'This email is unavailable.');
    }
  };

  register: RequestHandler = async (req, res) => {
    if (!req.is('application/json')) {
      return problem(res, 415, 'unsupported-content', 'Expected application/json.');
    }
    try {
      const user = await this.registerUser.execute(registration.parse(req.body));
      const profile = represent(user);
      res.status(201).set('ETag', profileTag(profile)).location(profile.links[0].href).type(mediaType).json(profile);
    } catch (error) {
      if (!(error instanceof RegistrationConflict)) throw error;
      problem(res, 409, 'registration-conflict', 'Unable to register with these details.');
    }
  };
}
