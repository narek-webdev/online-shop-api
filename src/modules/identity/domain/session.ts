export class InvalidGrant extends Error {}

export const accessLifetime = 15 * 60;
export const refreshLifetime = 30 * 24 * 60 * 60;

export type SessionTokens = {
  accessHash: string;
  refreshHash: string;
  accessExpiresAt: Date;
  refreshExpiresAt: Date;
};
