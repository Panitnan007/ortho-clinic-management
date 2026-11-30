import type { Role } from '../generated/prisma/enums.js';

/** The signed-in user as the rest of the app sees it — never carries the password hash. */
export interface AuthUser {
  id: number;
  username: string;
  fullName: string;
  role: Role;
  /** PATIENT accounts only: the patient whose portal this is */
  patientId: number | null;
}

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AuthUser;
    refreshTokens: false;
  }
}
