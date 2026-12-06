export interface User {
  id: number | string;
  name: string;
  email: string;
  role: string;
  phone?: string | null;
  employeeCode?: string | null;
  territory?: string | null;
  commissionRate?: number | null;
  imageId?: string | null;
  imageUrl?: string | null;
  active: boolean;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  tokenType?: string;
  expiresIn?: number;
}

export interface SessionResponse {
  user: User;
  tokens: TokenPair;
}

export interface MfaChallenge {
  mfaRequired: true;
  challengeToken: string;
}

export type LoginResult = SessionResponse | MfaChallenge;

export interface UserCreateRequest {
  name: string;
  email: string;
  password: string;
  role: string;
  phone?: string | null;
  employeeCode?: string | null;
  territory?: string | null;
  commissionRate?: number | null;
}

export interface UserUpdateRequest {
  name?: string;
  email?: string;
  role?: string;
  active?: boolean;
  phone?: string | null;
  employeeCode?: string | null;
  territory?: string | null;
  commissionRate?: number | null;
}

export interface UserRole {
  id: string;
  code: string;
  name: string;
  active: boolean;
}

export interface UserRoleUpdateRequest {
  name?: string;
  active?: boolean;
}

export interface UserRoleCreateRequest {
  code: string;
  name: string;
  active?: boolean;
}
