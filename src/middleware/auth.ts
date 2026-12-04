import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { customerAccounts, staffAccounts, storeSettings } from '../db/schema.ts';
import {
  ALL_PERMISSIONS,
  type CustomerAccount,
  type PermissionKey,
  type StaffAccount,
  type StaffPermissions,
  normalizeStaffIdList,
} from '../types.ts';

const FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');
function getSessionSecret(): string {
  return process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : FALLBACK_SECRET;
}

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const CUSTOMER_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface AuthRequest extends Request {
  staffUser?: StaffAccount;
  permissions?: StaffPermissions;
}

export interface CustomerAuthRequest extends Request {
  customerUser?: CustomerAccount;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

function safeEqualStrings(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function hasEnvAdminConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length >= 4);
}

export function verifyEnvAdminCredentials(username: string, password: string): boolean {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (!envPass || envPass.length < 4) return false;
  const envUser = (process.env.ADMIN_USERNAME?.trim() || 'admin').toLowerCase();
  return safeEqualStrings(username.trim().toLowerCase(), envUser) && safeEqualStrings(password, envPass);
}

export function buildEnvAdminAccount(overrides?: {
  fullName?: string;
  avatarUrl?: string;
}): StaffAccount {
  return {
    id: 0,
    username: process.env.ADMIN_USERNAME?.trim() || 'admin',
    fullName: overrides?.fullName?.trim() || 'المدير العام',
    role: 'مدير النظام',
    avatarUrl: overrides?.avatarUrl || '',
    branchId: null,
    allowedBranchIds: [],
    allowedTerminalIds: [],
    permissions: { ...ALL_PERMISSIONS },
    active: true,
    isOwner: true,
  };
}

export function parseIdArrayJson(raw: string | null | undefined): number[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return normalizeStaffIdList(parsed);
  } catch {
    return [];
  }
}

export function parsePermissions(raw: string | null | undefined, isOwner = false): StaffPermissions {
  if (isOwner) return { ...ALL_PERMISSIONS };
  const defaults: StaffPermissions = {
    viewAnalytics: false,
    usePos: false,
    manageInventory: false,
    manageDelivery: false,
    manageLoyalty: false,
    manageSupport: false,
    viewFinancials: false,
    viewInvoices: false,
    deleteInvoices: false,
    manageSeo: false,
    manageBranches: false,
    manageStaff: false,
    manageSettings: false,
  };
  if (!raw) return defaults;
  try {
    const parsed = JSON.parse(raw) as Partial<Record<PermissionKey, unknown>>;
    (Object.keys(defaults) as PermissionKey[]).forEach((key) => {
      defaults[key] = Boolean(parsed[key]);
    });
    return defaults;
  } catch {
    return defaults;
  }
}

export function toSafeStaffAccount(row: typeof staffAccounts.$inferSelect): StaffAccount {
  if (row.isOwner) {
    return {
      id: row.id,
      username: row.username,
      fullName: row.fullName,
      role: row.role,
      avatarUrl: row.avatarUrl || '',
      branchId: null,
      allowedBranchIds: [],
      allowedTerminalIds: [],
      permissions: parsePermissions(row.permissionsJson, true),
      active: row.active,
      isOwner: true,
      createdAt: row.createdAt,
    };
  }
  const parsedBranches = parseIdArrayJson(row.allowedBranchIdsJson);
  const allowedBranchIds =
    parsedBranches.length > 0
      ? parsedBranches
      : row.branchId && row.branchId > 0
        ? [row.branchId]
        : [];
  const allowedTerminalIds = parseIdArrayJson(row.allowedTerminalIdsJson);

  return {
    id: row.id,
    username: row.username,
    fullName: row.fullName,
    role: row.role,
    avatarUrl: row.avatarUrl || '',
    branchId: allowedBranchIds.length === 1 ? allowedBranchIds[0] : null,
    allowedBranchIds,
    allowedTerminalIds,
    permissions: parsePermissions(row.permissionsJson, false),
    active: row.active,
    isOwner: false,
    createdAt: row.createdAt,
  };
}

export function toSafeCustomerAccount(row: typeof customerAccounts.$inferSelect): CustomerAccount {
  return {
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    phone: row.phone,
    shippingAddress: row.shippingAddress,
    shippingZoneId: row.shippingZoneId ?? null,
    emailSubscribed: row.emailSubscribed,
    totalVisitSeconds: row.totalVisitSeconds,
    visitCount: row.visitCount,
    lastVisitAt: row.lastVisitAt,
    createdAt: row.createdAt,
  };
}

interface SignedStaffTokenPayload {
  tokenType: 'staff';
  sub: number;
  username: string;
  isEnvAdmin?: boolean;
  exp: number;
}

interface SignedCustomerTokenPayload {
  tokenType: 'customer';
  sub: number;
  email: string;
  exp: number;
}

function signRawPayload(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

function verifyRawPayload<T extends { exp: number }>(token: string): T | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(body)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as T;
    if (typeof decoded.exp !== 'number' || Date.now() > decoded.exp) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function signStaffToken(payload: Omit<SignedStaffTokenPayload, 'exp' | 'tokenType'>): string {
  const full: SignedStaffTokenPayload = {
    ...payload,
    tokenType: 'staff',
    exp: Date.now() + TOKEN_TTL_MS,
  };
  return signRawPayload(full);
}

export function verifyStaffToken(token: string): SignedStaffTokenPayload | null {
  const decoded = verifyRawPayload<SignedStaffTokenPayload>(token);
  if (!decoded || decoded.tokenType !== 'staff') {
    return null;
  }
  return decoded;
}

export function signCustomerToken(
  payload: Omit<SignedCustomerTokenPayload, 'exp' | 'tokenType'>
): string {
  const full: SignedCustomerTokenPayload = {
    ...payload,
    tokenType: 'customer',
    exp: Date.now() + CUSTOMER_TOKEN_TTL_MS,
  };
  return signRawPayload(full);
}

export function verifyCustomerToken(token: string): SignedCustomerTokenPayload | null {
  const decoded = verifyRawPayload<SignedCustomerTokenPayload>(token);
  if (!decoded || decoded.tokenType !== 'customer') {
    return null;
  }
  return decoded;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'غير مصرح: يرجى تسجيل الدخول أولاً' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const decoded = verifyStaffToken(token);
  if (!decoded) {
    return res.status(401).json({ error: 'جلسة الدخول غير صالحة أو منتهية' });
  }

  try {
    if (decoded.isEnvAdmin && hasEnvAdminConfigured()) {
      const sRows = await db
        .select({
          envAdminName: storeSettings.envAdminName,
          envAdminAvatarUrl: storeSettings.envAdminAvatarUrl,
        })
        .from(storeSettings)
        .limit(1);
      const envAdmin = buildEnvAdminAccount({
        fullName: sRows[0]?.envAdminName,
        avatarUrl: sRows[0]?.envAdminAvatarUrl,
      });
      req.staffUser = envAdmin;
      req.permissions = envAdmin.permissions;
      return next();
    }

    const rows = await db
      .select()
      .from(staffAccounts)
      .where(eq(staffAccounts.id, decoded.sub))
      .limit(1);

    const account = rows[0];
    if (!account || !account.active) {
      return res.status(401).json({ error: 'الحساب غير نشط أو غير موجود.' });
    }

    const safeAccount = toSafeStaffAccount(account);
    req.staffUser = safeAccount;
    req.permissions = safeAccount.permissions;
    return next();
  } catch (error) {
    console.error('Auth verification error:', error);
    return res.status(500).json({ error: 'تعذر التحقق من جلسة الدخول.' });
  }
};

export const requireCustomerAuth = async (
  req: CustomerAuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'يرجى تسجيل الدخول بحساب العميل أولاً.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const decoded = verifyCustomerToken(token);
  if (!decoded) {
    return res.status(401).json({ error: 'جلسة العميل غير صالحة أو منتهية.' });
  }

  try {
    const rows = await db
      .select()
      .from(customerAccounts)
      .where(eq(customerAccounts.id, decoded.sub))
      .limit(1);
    const account = rows[0];
    if (!account) {
      return res.status(401).json({ error: 'حساب العميل غير موجود.' });
    }
    req.customerUser = toSafeCustomerAccount(account);
    return next();
  } catch (error) {
    console.error('Customer auth verification error:', error);
    return res.status(500).json({ error: 'تعذر التحقق من جلسة العميل.' });
  }
};

export const optionalCustomerAuth = async (
  req: CustomerAuthRequest,
  _res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const decoded = verifyCustomerToken(token);
  if (!decoded) {
    return next();
  }
  try {
    const rows = await db
      .select()
      .from(customerAccounts)
      .where(eq(customerAccounts.id, decoded.sub))
      .limit(1);
    if (rows[0]) {
      req.customerUser = toSafeCustomerAccount(rows[0]);
    }
  } catch {
    // ignore optional lookup errors
  }
  return next();
};

export function requirePermission(perm: PermissionKey) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.staffUser || !req.permissions) {
      return res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
    }
    if (!req.permissions[perm]) {
      return res.status(403).json({ error: 'ليس لديك صلاحية للقيام بهذا الإجراء.' });
    }
    return next();
  };
}
