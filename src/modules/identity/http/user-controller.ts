import type { RequestHandler } from 'express';
import { z } from 'zod';
import type { RegisterUser } from '../application/register-user.js';
import { RegistrationConflict } from '../domain/user.js';
import { link, mediaType } from '../../../shared/http/representation.js';
import { problem } from '../../../shared/http/problem.js';

const name = z.string().trim().min(1).max(120);
const registration = z.strictObject({
  name,
  surname: name,
  email: z.string().trim().max(254).pipe(z.email()),
  password: z.string().min(12).max(128),
});

export class UserController {
  constructor(private readonly registerUser: RegisterUser) {}

  register: RequestHandler = async (req, res) => {
    if (!req.is('application/json')) {
      return problem(res, 415, 'unsupported-content', 'Expected application/json.');
    }
    try {
      const user = await this.registerUser.execute(registration.parse(req.body));
      const self = link('self', '/users/me');
      res.status(201).location(self.href).type(mediaType).json({
        data: {
          id: user.id,
          name: user.name,
          surname: user.surname,
          email: user.email,
          created_at: user.createdAt,
          updated_at: user.updatedAt,
        },
        links: [self],
        actions: [],
      });
    } catch (error) {
      if (!(error instanceof RegistrationConflict)) throw error;
      problem(res, 409, 'registration-conflict', 'Unable to register with these details.');
    }
  };
}
