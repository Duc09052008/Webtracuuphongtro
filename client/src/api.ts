import { staticApi } from './fallbackStore';
import {
  buildCompactRoomsSummary,
  buildLocalAiFallbackReply,
  type AiChatReply,
  type AiChatTurn,
} from './utils/aiFallback';
import type {
  AdminOverviewResponse,
  ApprovalStatus,
  AuthResponse,
  AuthUser,
  BillingTotals,
  BootstrapData,
  CustomerInquiryItem,
  CustomerReportItem,
  CustomerTenancyResponse,
  DirectoryFilters,
  LandlordInquiry,
  LandlordOpenReportItem,
  LandlordTrustStats,
  LeadStatus,
  MonthlyBill,
  Room,
  RoomDetailResponse,
  RoomsListResponse,
  RoomStatus,
  RoomSummaryStats,
  RoomTenant,
  SiteConfig,
  UpsertRoomPayload,
  UpsertTenantPayload,
  UserRole,
  CreateMonthlyBillPayload,
  VisitorAnalyticsResponse,
} from './types';

const TOKEN_STORAGE_KEY = 'nexus_auth_token';
const API_BASE_STORAGE_KEY = 'nexus_api_base';
const VISITOR_SESSION_KEY = 'nexus_tab_session_v2';
const VISITOR_DEVICE_KEY = 'nexus_device_id_v1';

function resolveInitialApiBase(): string {
  if (typeof window === 'undefined') return '';
  try {
    const params = new URLSearchParams(window.location.search);
    const paramApi = params.get('api');
    if (paramApi) {
      const trimmed = paramApi.trim().replace(/\/+$/, '');
      if (trimmed === 'clear' || trimmed === 'local' || trimmed === 'static') {
        localStorage.removeItem(API_BASE_STORAGE_KEY);
      } else if (/^https?:\/\//i.test(trimmed)) {
        localStorage.setItem(API_BASE_STORAGE_KEY, trimmed);
        return trimmed;
      }
    }
    const stored = localStorage.getItem(API_BASE_STORAGE_KEY);
    if (stored && /^https?:\/\//i.test(stored.trim())) {
      return stored.trim().replace(/\/+$/, '');
    }
  } catch {
    // ignore storage access issues
  }
  const envUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim() ?? '';
  // Ephemeral trycloudflare.com quick-tunnels expire on PC restart; only allow permanent domains from build-time VITE_API_URL
  if (envUrl && /\.trycloudflare\.com\b/i.test(envUrl)) {
    return '';
  }
  return envUrl ? envUrl.replace(/\/+$/, '') : '';
}

let customApiBase = resolveInitialApiBase();

// Detects whether live .NET + SQL Server backend is reachable; allows Option C remote API URL even on static hosts
let useStaticFallback =
  typeof window !== 'undefined' &&
  !customApiBase &&
  (window.location.hostname.endsWith('github.io') ||
    window.location.hostname.endsWith('pages.dev') ||
    window.location.hostname.endsWith('vercel.app') ||
    window.location.protocol === 'file:');

export function isStaticFallbackMode(): boolean {
  return useStaticFallback;
}

export function getApiConnectionInfo(): { mode: 'live' | 'static'; apiBase: string } {
  return {
    mode: useStaticFallback ? 'static' : 'live',
    apiBase: customApiBase || (typeof window !== 'undefined' ? window.location.origin : ''),
  };
}

export function setCustomApiBase(url: string | null): void {
  const clean = (url ?? '').trim().replace(/\/+$/, '');
  const existingToken = getStoredToken();
  if (!clean) {
    localStorage.removeItem(API_BASE_STORAGE_KEY);
    customApiBase = (import.meta.env.VITE_API_URL as string | undefined)?.trim().replace(/\/+$/, '') ?? '';
  } else {
    localStorage.setItem(API_BASE_STORAGE_KEY, clean);
    customApiBase = clean;
    useStaticFallback = false;
    // Clear static-demo token so live SQL backend requests aren't intercepted by fallbackStore
    if (staticApi.isStaticToken(existingToken)) {
      setStoredToken(null);
    }
  }
}

export function getVisitorSessionId(): string {
  try {
    let id = sessionStorage.getItem(VISITOR_SESSION_KEY);
    if (!id) {
      id = `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      sessionStorage.setItem(VISITOR_SESSION_KEY, id);
    }
    return id;
  } catch {
    return `tab-${Date.now().toString(36)}`;
  }
}

export function getVisitorDeviceId(): string {
  try {
    let id = localStorage.getItem(VISITOR_DEVICE_KEY);
    if (!id) {
      id = `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem(VISITOR_DEVICE_KEY, id);
    }
    return id;
  } catch {
    return getVisitorSessionId();
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function resolveAssetUrl(url: string): string {
  if (!url) return './images/rooms/room-set-1-main.png';
  if (url.startsWith('/images/')) return `.${url}`;
  return url;
}

function normalizeRoomAssets(room: Room): Room {
  return {
    ...room,
    primaryImageUrl: resolveAssetUrl(room.primaryImageUrl),
    images: (room.images ?? []).map((img) => ({
      ...img,
      imageUrl: resolveAssetUrl(img.imageUrl),
    })),
  };
}

async function requestJson<T>(url: string, init: RequestInit | undefined, fallbackFn: () => T): Promise<T> {
  const token = getStoredToken();
  if (useStaticFallback || staticApi.isStaticToken(token)) {
    return fallbackFn();
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string>) ?? {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  try {
    const targetUrl = customApiBase && url.startsWith('/') ? `${customApiBase}${url}` : url;
    const controller = customApiBase ? new AbortController() : null;
    const timeoutId = controller ? window.setTimeout(() => controller.abort(), 4500) : null;
    let res: Response;
    try {
      res = await fetch(targetUrl, {
        ...(customApiBase ? { credentials: 'omit' as RequestCredentials } : {}),
        ...init,
        signal: controller?.signal ?? init?.signal,
        headers,
      });
    } finally {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    }
    const contentType = res.headers.get('content-type') || '';

    // If static host or dead reverse tunnel (e.g. Cloudflare 530/502/503) returns non-JSON HTML, fallback cleanly
    if (!contentType.includes('application/json')) {
      if (res.status === 404 || res.status === 405 || res.status >= 500 || res.ok) {
        if (/\.trycloudflare\.com\b/i.test(customApiBase)) {
          try {
            localStorage.removeItem(API_BASE_STORAGE_KEY);
          } catch {
            // ignore
          }
          customApiBase = '';
        }
        useStaticFallback = true;
        return fallbackFn();
      }
    }

    if (!res.ok) {
      let message = `Lỗi máy chủ (${res.status})`;
      try {
        const errBody = await res.json();
        if (errBody?.message) message = errBody.message;
      } catch {
        // ignore
      }
      throw new Error(message);
    }

    return (await res.json()) as T;
  } catch (err) {
    // Network error or dead tunnel timeout: fallback automatically
    if (
      err instanceof TypeError ||
      (err instanceof DOMException && err.name === 'AbortError')
    ) {
      if (/\.trycloudflare\.com\b/i.test(customApiBase)) {
        try {
          localStorage.removeItem(API_BASE_STORAGE_KEY);
        } catch {
          // ignore
        }
        customApiBase = '';
      }
      useStaticFallback = true;
      return fallbackFn();
    }
    throw err;
  }
}

function normalizeAuthUser(user: AuthUser): AuthUser {
  const roleUpper = String(user.role || 'CUSTOMER').trim().toUpperCase();
  const normalizedRole: UserRole =
    roleUpper === 'ADMIN' || roleUpper === 'LANDLORD' ? roleUpper : 'CUSTOMER';
  return { ...user, role: normalizedRole };
}

export async function loginUser(identifier: string, password: string): Promise<AuthResponse> {
  const res = await requestJson<AuthResponse>(
    '/api/auth/login',
    { method: 'POST', body: JSON.stringify({ identifier, password }) },
    () => staticApi.login(identifier, password)
  );
  return { ...res, user: normalizeAuthUser(res.user) };
}

export async function registerUser(payload: {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  role: 'CUSTOMER' | 'LANDLORD';
  zaloPhone?: string;
  quickPin?: string;
}): Promise<AuthResponse> {
  const res = await requestJson<AuthResponse>(
    '/api/auth/register',
    { method: 'POST', body: JSON.stringify(payload) },
    () => staticApi.register(payload)
  );
  return { ...res, user: normalizeAuthUser(res.user) };
}

export async function fetchCurrentUser(): Promise<{ user: AuthUser }> {
  const res = await requestJson<{ user: AuthUser }>(
    '/api/auth/me',
    undefined,
    () => staticApi.me(getStoredToken())
  );
  return { user: normalizeAuthUser(res.user) };
}

export function verifyQuickPin(pin: string): Promise<{ valid: boolean; message: string }> {
  return requestJson(
    '/api/auth/verify-pin',
    { method: 'POST', body: JSON.stringify({ pin }) },
    () => staticApi.verifyPin(getStoredToken(), pin)
  );
}

export function updateProfile(payload: {
  fullName?: string;
  zaloPhone?: string;
  quickPin?: string;
  bankBin?: string;
  bankAccountNo?: string;
  bankAccountName?: string;
}): Promise<{ user: AuthUser }> {
  return requestJson(
    '/api/auth/profile',
    { method: 'PATCH', body: JSON.stringify(payload) },
    () => staticApi.updateProfile(payload, getStoredToken())
  );
}

export function changePassword(
  currentPassword: string,
  newPassword: string
): Promise<{ updated: boolean; message: string }> {
  return requestJson(
    '/api/auth/change-password',
    { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) },
    () => staticApi.changePassword(currentPassword, newPassword, getStoredToken())
  );
}

export function requestPasswordReset(
  identifier: string,
  note?: string
): Promise<{ submitted: boolean; message: string }> {
  return requestJson(
    '/api/auth/forgot-password',
    { method: 'POST', body: JSON.stringify({ identifier, note }) },
    () => staticApi.requestPasswordReset(identifier, note)
  );
}

export async function fetchBootstrap(): Promise<BootstrapData> {
  const data = await requestJson<BootstrapData>(
    '/api/bootstrap',
    undefined,
    () => staticApi.bootstrap(getStoredToken())
  );
  return {
    ...data,
    recentAvailableRooms: data.recentAvailableRooms.map(normalizeRoomAssets),
  };
}

export async function fetchRooms(filters: Partial<DirectoryFilters>): Promise<RoomsListResponse> {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.onlyAvailable) params.set('onlyAvailable', 'true');
  if (filters.wardIds && filters.wardIds.length > 0) params.set('wardIds', filters.wardIds.join(','));
  if (filters.landmarkId) params.set('landmarkId', String(filters.landmarkId));
  if (filters.maxDistance) params.set('maxDistance', String(filters.maxDistance));
  if (filters.minArea) params.set('minArea', String(filters.minArea));
  if (filters.priceRanges && filters.priceRanges.length > 0) params.set('priceRanges', filters.priceRanges.join(','));
  if (filters.amenityCodes && filters.amenityCodes.length > 0) params.set('amenityCodes', filters.amenityCodes.join(','));
  if (filters.categoryTag) params.set('categoryTag', filters.categoryTag);
  if (filters.sort) params.set('sort', filters.sort);

  const qs = params.toString();
  const res = await requestJson<RoomsListResponse>(
    `/api/rooms${qs ? `?${qs}` : ''}`,
    undefined,
    () => staticApi.rooms(filters, getStoredToken())
  );
  return {
    ...res,
    items: res.items.map(normalizeRoomAssets),
  };
}

export async function fetchRoomDetail(codeOrId: string): Promise<RoomDetailResponse> {
  const res = await requestJson<RoomDetailResponse>(
    `/api/rooms/${encodeURIComponent(codeOrId)}`,
    undefined,
    () => staticApi.roomDetail(codeOrId, getStoredToken())
  );
  return {
    ...res,
    room: normalizeRoomAssets(res.room),
    similarAvailableRooms: res.similarAvailableRooms.map(normalizeRoomAssets),
  };
}

export function logZaloInquiry(
  roomId: number,
  estimatedMonthlyTotal?: number,
  channel = 'ZALO_WEB',
  appointment?: {
    customerName?: string;
    customerPhone?: string;
    appointmentNote?: string;
    leadStatus?: LeadStatus;
  }
): Promise<{ logged: boolean }> {
  return requestJson(
    `/api/rooms/${roomId}/inquiries`,
    {
      method: 'POST',
      body: JSON.stringify({
        estimatedMonthlyTotal,
        channel,
        ...appointment,
      }),
    },
    () => staticApi.logInquiry(roomId, estimatedMonthlyTotal, channel, getStoredToken(), appointment)
  );
}

export function reportRoom(
  roomId: number,
  reason: string,
  details?: string
): Promise<{ reported: boolean; openReportCount?: number; message: string }> {
  return requestJson(
    `/api/rooms/${roomId}/reports`,
    { method: 'POST', body: JSON.stringify({ reason, details }) },
    () => staticApi.reportRoom(roomId, reason, details, getStoredToken())
  );
}

export function verifyRoomAccuracy(
  roomId: number,
  note?: string
): Promise<{ verifiedMatchCount: number; ownerTrustScore: number; message: string }> {
  return requestJson(
    `/api/rooms/${roomId}/verify`,
    { method: 'POST', body: JSON.stringify({ isAccurate: true, note }) },
    () => staticApi.verifyRoomAccuracy(roomId, note, getStoredToken())
  );
}

export async function fetchSavedRooms(): Promise<{ items: Room[] }> {
  const res = await requestJson<{ items: Room[] }>(
    '/api/customer/saved',
    undefined,
    () => staticApi.savedRooms(getStoredToken())
  );
  return { items: res.items.map(normalizeRoomAssets) };
}

export function saveRoom(roomId: number): Promise<{ saved: boolean }> {
  return requestJson(
    `/api/customer/saved/${roomId}`,
    { method: 'POST' },
    () => staticApi.toggleSave(roomId, true, getStoredToken())
  );
}

export function unsaveRoom(roomId: number): Promise<{ saved: boolean }> {
  return requestJson(
    `/api/customer/saved/${roomId}`,
    { method: 'DELETE' },
    () => staticApi.toggleSave(roomId, false, getStoredToken())
  );
}

export function fetchCustomerInquiries(): Promise<{ items: CustomerInquiryItem[] }> {
  return requestJson(
    '/api/customer/inquiries',
    undefined,
    () => staticApi.customerInquiries(getStoredToken())
  );
}

export function cancelCustomerInquiry(inquiryId: number): Promise<{ inquiryId: number; leadStatus: string }> {
  return requestJson(
    `/api/customer/inquiries/${inquiryId}/cancel`,
    { method: 'PATCH' },
    () => staticApi.cancelCustomerInquiry(inquiryId, getStoredToken())
  );
}

export function fetchCustomerReports(): Promise<{ items: CustomerReportItem[] }> {
  return requestJson(
    '/api/customer/reports',
    undefined,
    () => staticApi.customerReports(getStoredToken())
  );
}

export function fetchCustomerTenancy(): Promise<CustomerTenancyResponse> {
  return requestJson(
    '/api/customer/tenancy',
    undefined,
    () => staticApi.customerTenancy(getStoredToken())
  );
}

export async function fetchLandlordRooms(): Promise<{
  items: Room[];
  summary: RoomSummaryStats;
  recentInquiries: LandlordInquiry[];
  tenants?: RoomTenant[];
  pastTenants?: RoomTenant[];
  recentBills?: MonthlyBill[];
  billingTotals?: BillingTotals;
  openReports?: LandlordOpenReportItem[];
  rejectionNotes?: Record<number, string>;
  nextSuggestedRoomCode?: string;
  trustStats?: LandlordTrustStats;
}> {
  const res = await requestJson<{
    items: Room[];
    summary: RoomSummaryStats;
    recentInquiries: LandlordInquiry[];
    tenants?: RoomTenant[];
    pastTenants?: RoomTenant[];
    recentBills?: MonthlyBill[];
    billingTotals?: BillingTotals;
    openReports?: LandlordOpenReportItem[];
    rejectionNotes?: Record<number, string>;
    nextSuggestedRoomCode?: string;
    trustStats?: LandlordTrustStats;
  }>(
    '/api/landlord/rooms',
    undefined,
    () => staticApi.landlordRooms(getStoredToken())
  );
  return { ...res, items: res.items.map(normalizeRoomAssets) };
}

export function upsertRoomTenant(
  roomId: number,
  payload: UpsertTenantPayload
): Promise<{ tenant: RoomTenant; autoBooked: boolean }> {
  return requestJson(
    `/api/landlord/rooms/${roomId}/tenant`,
    { method: 'PUT', body: JSON.stringify(payload) },
    () => staticApi.upsertRoomTenant(roomId, payload, getStoredToken())
  );
}

export function checkoutRoomTenant(
  roomId: number,
  force = false
): Promise<{ checkedOut: boolean; roomCode: string; unpaidBillCount?: number }> {
  return requestJson(
    `/api/landlord/rooms/${roomId}/tenant${force ? '?force=true' : ''}`,
    { method: 'DELETE' },
    () => staticApi.checkoutRoomTenant(roomId, getStoredToken(), force)
  );
}

export function createRoomBill(
  roomId: number,
  payload: CreateMonthlyBillPayload
): Promise<{ bill: MonthlyBill }> {
  return requestJson(
    `/api/landlord/rooms/${roomId}/bills`,
    { method: 'POST', body: JSON.stringify(payload) },
    () => staticApi.createRoomBill(roomId, payload, getStoredToken())
  );
}

export function toggleBillPaid(
  billId: number,
  isPaid: boolean
): Promise<{ billId: number; isPaid: boolean }> {
  return requestJson(
    `/api/landlord/bills/${billId}/paid`,
    { method: 'PATCH', body: JSON.stringify({ isPaid }) },
    () => staticApi.toggleBillPaid(billId, isPaid, getStoredToken())
  );
}

export async function toggleLandlordRoomStatus(
  roomId: number,
  status: RoomStatus,
  note?: string
): Promise<{ room: Room; summary: RoomSummaryStats }> {
  const res = await requestJson<{ room: Room; summary: RoomSummaryStats }>(
    `/api/landlord/rooms/${roomId}/status`,
    { method: 'PATCH', body: JSON.stringify({ status, note }) },
    () => staticApi.toggleLandlordStatus(roomId, status, note, getStoredToken())
  );
  return { ...res, room: normalizeRoomAssets(res.room) };
}

export async function createLandlordRoom(
  payload: UpsertRoomPayload
): Promise<{ room: Room; summary: RoomSummaryStats }> {
  const res = await requestJson<{ room: Room; summary: RoomSummaryStats }>(
    '/api/landlord/rooms',
    { method: 'POST', body: JSON.stringify(payload) },
    () => staticApi.upsertLandlordRoom(payload, undefined, getStoredToken())
  );
  return { ...res, room: normalizeRoomAssets(res.room) };
}

export async function updateLandlordRoom(
  roomId: number,
  payload: UpsertRoomPayload
): Promise<{ room: Room; summary: RoomSummaryStats }> {
  const res = await requestJson<{ room: Room; summary: RoomSummaryStats }>(
    `/api/landlord/rooms/${roomId}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    () => staticApi.upsertLandlordRoom(payload, roomId, getStoredToken())
  );
  return { ...res, room: normalizeRoomAssets(res.room) };
}

export function deleteLandlordRoom(
  roomId: number
): Promise<{ deleted: boolean; summary: RoomSummaryStats }> {
  return requestJson(
    `/api/landlord/rooms/${roomId}`,
    { method: 'DELETE' },
    () => staticApi.deleteLandlordRoom(roomId, getStoredToken())
  );
}

export function updateInquiryLead(
  inquiryId: number,
  leadStatus: LeadStatus,
  appointmentNote?: string
): Promise<{ inquiryId: number; leadStatus: LeadStatus; autoBooked: boolean; autoReopened?: boolean; roomCode: string }> {
  return requestJson(
    `/api/landlord/inquiries/${inquiryId}`,
    { method: 'PATCH', body: JSON.stringify({ leadStatus, appointmentNote }) },
    () => staticApi.updateInquiryLead(inquiryId, leadStatus, appointmentNote, getStoredToken())
  );
}

export function createLandlordInquiry(payload: {
  roomId: number;
  customerName: string;
  customerPhone?: string;
  appointmentNote?: string;
  leadStatus: LeadStatus;
  estimatedMonthlyTotal?: number;
}): Promise<{ inquiryId: number; autoBooked: boolean; roomCode: string }> {
  return requestJson(
    '/api/landlord/inquiries',
    { method: 'POST', body: JSON.stringify(payload) },
    () => staticApi.createLandlordInquiry(payload, getStoredToken())
  );
}

export async function fetchAdminOverview(): Promise<AdminOverviewResponse> {
  const res = await requestJson<AdminOverviewResponse>(
    '/api/admin/overview',
    undefined,
    () => staticApi.adminOverview(getStoredToken())
  );
  return { ...res, rooms: res.rooms.map(normalizeRoomAssets) };
}

export function updateRoomApproval(
  roomId: number,
  approvalStatus: ApprovalStatus,
  reason?: string
): Promise<{ roomId: number; approvalStatus: ApprovalStatus; reason?: string | null }> {
  return requestJson(
    `/api/admin/rooms/${roomId}/approval`,
    { method: 'PATCH', body: JSON.stringify({ approvalStatus, reason: reason?.trim() || undefined }) },
    () => staticApi.updateApproval(roomId, approvalStatus, getStoredToken(), reason)
  );
}

export function updateUserStatus(
  userId: number,
  payload: { isActive?: boolean; isVerified?: boolean }
): Promise<{ updated: boolean }> {
  return requestJson(
    `/api/admin/users/${userId}/status`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    () => staticApi.updateUserStatus(userId, payload, getStoredToken())
  );
}

export function adminCreateUser(payload: {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  role: UserRole;
  zaloPhone?: string;
  quickPin?: string;
  isVerified: boolean;
}): Promise<{ userId: number }> {
  return requestJson(
    '/api/admin/users',
    { method: 'POST', body: JSON.stringify(payload) },
    () => staticApi.adminCreateUser(payload, getStoredToken())
  );
}

export function adminUpdateUser(
  userId: number,
  payload: {
    fullName: string;
    email: string;
    phone: string;
    role: UserRole;
    zaloPhone?: string;
    quickPin?: string;
    isVerified: boolean;
    isActive: boolean;
  }
): Promise<{ updated: boolean }> {
  return requestJson(
    `/api/admin/users/${userId}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    () => staticApi.adminUpdateUser(userId, payload, getStoredToken())
  );
}

export function adminResetPassword(
  userId: number,
  payload: { newPassword: string; newQuickPin?: string }
): Promise<{ updated: boolean; message: string }> {
  return requestJson(
    `/api/admin/users/${userId}/password`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    () => staticApi.adminResetPassword(userId, payload, getStoredToken())
  );
}

export function adminDeleteUser(userId: number): Promise<{ deleted: boolean }> {
  return requestJson(
    `/api/admin/users/${userId}`,
    { method: 'DELETE' },
    () => staticApi.adminDeleteUser(userId, getStoredToken())
  );
}

export function resolveReport(
  reportId: number,
  reportStatus: 'OPEN' | 'RESOLVED',
  options?: { confirmViolation?: boolean; hideRoom?: boolean }
): Promise<{ reportId: number; reportStatus: string; resolutionType?: string | null }> {
  return requestJson(
    `/api/admin/reports/${reportId}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        reportStatus,
        confirmViolation: options?.confirmViolation ?? false,
        hideRoom: options?.hideRoom ?? false,
      }),
    },
    () => staticApi.resolveReport(reportId, reportStatus, getStoredToken(), options)
  );
}

export function adminCreateWard(payload: {
  name: string;
  district: string;
  isFilterFeatured: boolean;
}): Promise<{ wardId: number }> {
  return requestJson(
    '/api/admin/wards',
    { method: 'POST', body: JSON.stringify(payload) },
    () => staticApi.adminCreateWard(payload, getStoredToken())
  );
}

export function adminCreateLandmark(payload: {
  name: string;
  shortName: string;
  subtitle: string;
  category: 'UNIVERSITY' | 'INDUSTRIAL_ZONE' | 'AREA';
  iconName: string;
  wardId: number;
}): Promise<{ landmarkId: number }> {
  return requestJson(
    '/api/admin/landmarks',
    { method: 'POST', body: JSON.stringify(payload) },
    () => staticApi.adminCreateLandmark(payload, getStoredToken())
  );
}

export function adminUpdateWard(
  wardId: number,
  payload: { name: string; district: string; isFilterFeatured: boolean }
): Promise<{ updated: boolean }> {
  return requestJson(
    `/api/admin/wards/${wardId}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    () => staticApi.adminUpdateWard(wardId, payload, getStoredToken())
  );
}

export function adminDeleteWard(wardId: number): Promise<{ deleted: boolean }> {
  return requestJson(
    `/api/admin/wards/${wardId}`,
    { method: 'DELETE' },
    () => staticApi.adminDeleteWard(wardId, getStoredToken())
  );
}

export function adminUpdateLandmark(
  landmarkId: number,
  payload: {
    name: string;
    shortName: string;
    subtitle: string;
    category: 'UNIVERSITY' | 'INDUSTRIAL_ZONE' | 'AREA';
    iconName: string;
    wardId: number;
  }
): Promise<{ updated: boolean }> {
  return requestJson(
    `/api/admin/landmarks/${landmarkId}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    () => staticApi.adminUpdateLandmark(landmarkId, payload, getStoredToken())
  );
}

export function adminDeleteLandmark(landmarkId: number): Promise<{ deleted: boolean }> {
  return requestJson(
    `/api/admin/landmarks/${landmarkId}`,
    { method: 'DELETE' },
    () => staticApi.adminDeleteLandmark(landmarkId, getStoredToken())
  );
}

export function adminCreateAmenity(payload: {
  code: string;
  label: string;
  iconName: string;
  isFilterable: boolean;
}): Promise<{ amenityId: number }> {
  return requestJson(
    '/api/admin/amenities',
    { method: 'POST', body: JSON.stringify(payload) },
    () => staticApi.adminCreateAmenity(payload, getStoredToken())
  );
}

export function adminUpdateAmenity(
  amenityId: number,
  payload: { code: string; label: string; iconName: string; isFilterable: boolean }
): Promise<{ updated: boolean }> {
  return requestJson(
    `/api/admin/amenities/${amenityId}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    () => staticApi.adminUpdateAmenity(amenityId, payload, getStoredToken())
  );
}

export function adminDeleteAmenity(amenityId: number): Promise<{ deleted: boolean }> {
  return requestJson(
    `/api/admin/amenities/${amenityId}`,
    { method: 'DELETE' },
    () => staticApi.adminDeleteAmenity(amenityId, getStoredToken())
  );
}

export function resolvePasswordResetRequest(requestId: number): Promise<{ resolved: boolean }> {
  return requestJson(
    `/api/admin/password-requests/${requestId}/resolve`,
    { method: 'PATCH' },
    () => staticApi.resolvePasswordResetRequest(requestId, getStoredToken())
  );
}

export function adminUpdateSettings(payload: Partial<SiteConfig>): Promise<{ updated: boolean }> {
  return requestJson(
    '/api/admin/settings',
    { method: 'PUT', body: JSON.stringify(payload) },
    () => staticApi.adminUpdateSettings(payload, getStoredToken())
  );
}

export async function adminToggleRoomStatus(
  roomId: number,
  status: RoomStatus,
  note?: string
): Promise<{ room: Room; summary: RoomSummaryStats }> {
  const res = await requestJson<{ room: Room; summary: RoomSummaryStats }>(
    `/api/admin/rooms/${roomId}/status`,
    { method: 'PATCH', body: JSON.stringify({ status, note }) },
    () => staticApi.adminToggleRoomStatus(roomId, status, note, getStoredToken())
  );
  return { ...res, room: normalizeRoomAssets(res.room) };
}

export async function adminCreateRoom(
  payload: UpsertRoomPayload
): Promise<{ room: Room; summary: RoomSummaryStats }> {
  const res = await requestJson<{ room: Room; summary: RoomSummaryStats }>(
    '/api/admin/rooms',
    { method: 'POST', body: JSON.stringify(payload) },
    () => staticApi.adminCreateRoom(payload, getStoredToken())
  );
  return { ...res, room: normalizeRoomAssets(res.room) };
}

export async function adminUpdateRoom(
  roomId: number,
  payload: UpsertRoomPayload
): Promise<{ room: Room; summary: RoomSummaryStats }> {
  const res = await requestJson<{ room: Room; summary: RoomSummaryStats }>(
    `/api/admin/rooms/${roomId}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    () => staticApi.adminUpdateRoom(roomId, payload, getStoredToken())
  );
  return { ...res, room: normalizeRoomAssets(res.room) };
}

export function adminDeleteRoom(
  roomId: number
): Promise<{ deleted: boolean; summary: RoomSummaryStats }> {
  return requestJson(
    `/api/admin/rooms/${roomId}`,
    { method: 'DELETE' },
    () => staticApi.adminDeleteRoom(roomId, getStoredToken())
  );
}

export function trackVisitorPage(
  pageName: string,
  pagePath: string,
  roomCode?: string | null
): Promise<{ recorded: boolean }> {
  const payload = {
    sessionId: getVisitorSessionId(),
    deviceId: getVisitorDeviceId(),
    pageName,
    pagePath,
    roomCode: roomCode ?? null,
    screenWidth: typeof window !== 'undefined' ? window.screen?.width || window.innerWidth : undefined,
    screenHeight: typeof window !== 'undefined' ? window.screen?.height || window.innerHeight : undefined,
    referrer: typeof document !== 'undefined' && document.referrer ? document.referrer.slice(0, 220) : null,
  };
  return requestJson(
    '/api/analytics/visit',
    { method: 'POST', body: JSON.stringify(payload) },
    () => staticApi.recordVisit(payload, getStoredToken())
  ).catch(() => ({ recorded: false }));
}

export function sendVisitorHeartbeat(
  pageName: string,
  pagePath: string,
  roomCode: string | null | undefined,
  isVisible: boolean,
  isClosing = false
): Promise<{ alive: boolean }> {
  const payload = {
    sessionId: getVisitorSessionId(),
    deviceId: getVisitorDeviceId(),
    pageName,
    pagePath,
    roomCode: roomCode ?? null,
    screenWidth: typeof window !== 'undefined' ? window.screen?.width || window.innerWidth : undefined,
    screenHeight: typeof window !== 'undefined' ? window.screen?.height || window.innerHeight : undefined,
    isVisible,
    isClosing,
  };
  if (isClosing && !useStaticFallback && !customApiBase && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    try {
      const sent = navigator.sendBeacon(
        '/api/analytics/heartbeat',
        new Blob([JSON.stringify(payload)], { type: 'application/json' })
      );
      if (sent) return Promise.resolve({ alive: false });
    } catch {
      // fall through to fetch keepalive
    }
  }
  return requestJson(
    '/api/analytics/heartbeat',
    { method: 'POST', body: JSON.stringify(payload), keepalive: isClosing },
    () => staticApi.recordHeartbeat(payload, getStoredToken())
  ).catch(() => ({ alive: !isClosing }));
}

export function fetchAdminAnalytics(
  range: '24h' | '7d' | '30d' = '24h'
): Promise<VisitorAnalyticsResponse> {
  return requestJson(
    `/api/admin/analytics?range=${range}`,
    undefined,
    () => staticApi.adminAnalytics(range, getStoredToken())
  );
}

export async function sendAiChatMessage(payload: {
  message: string;
  history: AiChatTurn[];
  rooms: Room[];
  userRole: UserRole | 'GUEST';
  currentPage?: string;
}): Promise<AiChatReply> {
  const token = getStoredToken();
  const useDotNet = !useStaticFallback && !staticApi.isStaticToken(token);
  const endpoint = useDotNet
    ? customApiBase
      ? `${customApiBase}/api/ai/chat`
      : '/api/ai/chat'
    : '/api/ai-chat';

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (useDotNet && token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const body = useDotNet
    ? {
        message: payload.message,
        history: payload.history.slice(-8),
        currentPage: payload.currentPage,
      }
    : {
        message: payload.message,
        history: payload.history.slice(-8),
        userRole: payload.userRole,
        currentPage: payload.currentPage,
        roomsSummary: buildCompactRoomsSummary(payload.rooms),
      };

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = (await res.json()) as {
        fallback?: boolean;
        reply?: string;
        recommendedRoomCodes?: string[];
        model?: string;
      };
      if (!data.fallback && data.reply?.trim()) {
        return {
          reply: data.reply.trim(),
          recommendedRoomCodes: data.recommendedRoomCodes ?? [],
          source: 'gemini',
          model: data.model,
        };
      }
    }
  } catch {
    // Network or static host without serverless function -> graceful local fallback below
  }

  return buildLocalAiFallbackReply(payload.message, payload.rooms, payload.userRole);
}
