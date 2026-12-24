export type UserProfile = {
  id: string;
  name: string;
  surname: string;
  email: string;
  createdAt: Date;
  updatedAt: Date;
};

export class RegistrationConflict extends Error {}
export class EmailConflict extends Error {}
