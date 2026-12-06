export interface MfaStatus {
  enabled: boolean;
  recoveryCodesRemaining?: number;
  recoveryCodes?: string[];
  reauthenticationRequired?: boolean;
}

export interface MfaEnrollment {
  secret: string;
  otpauthUri: string;
  expiresIn: number;
}

export interface AccountSession {
  id: string;
  createdAt: string;
  userAgent: string | null;
  ipAddress: string | null;
  current: boolean;
}
