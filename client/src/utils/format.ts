import type { Room } from '../types';

export function formatPriceVnd(price: number): string {
  return `${price.toLocaleString('vi-VN')}đ/tháng`;
}

export function formatMoney(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${meters}m`;
  const km = (meters / 1000).toFixed(1).replace(/\.0$/, '');
  return `${km}km`;
}

export function formatRelativeTime(isoString: string): string {
  const date = new Date(isoString);
  const diffMs = Date.now() - date.getTime();
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  if (mins < 60) return `${mins} phút trước`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Hôm qua';
  if (days < 30) return `${days} ngày trước`;
  return date.toLocaleDateString('vi-VN');
}

export function normalizeCodeParam(code: string): string {
  return code.replace(/^#/, '').trim().toUpperCase();
}

export function computeDefaultMonthlyEstimate(room: Room, kwh = 50, waterUnits = 4, people = 1): number {
  const elec = Math.max(0, kwh) * room.electricityPrice;
  const water =
    room.waterBillingType === 'PER_PERSON'
      ? Math.max(1, people) * room.waterPrice
      : Math.max(0, waterUnits) * room.waterPrice;
  return room.monthlyPrice + elec + water + room.wifiFee + room.garbageFee + room.parkingFee;
}

const DEMO_ZALO_KEY = 'nexus_demo_zalo_override';

export function getDemoZaloOverride(): string {
  if (typeof window === 'undefined') return '';
  try {
    return localStorage.getItem(DEMO_ZALO_KEY) || '';
  } catch {
    return '';
  }
}

export function setDemoZaloOverride(phone: string): void {
  if (typeof window === 'undefined') return;
  const cleaned = phone.replace(/\D/g, '');
  try {
    if (cleaned.length >= 9) {
      localStorage.setItem(DEMO_ZALO_KEY, cleaned);
    } else {
      localStorage.removeItem(DEMO_ZALO_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getEffectiveZaloPhone(room: Room): { phone: string; isOverridden: boolean } {
  const override = getDemoZaloOverride();
  if (override.length >= 9) {
    return { phone: override, isOverridden: true };
  }
  const fallback = (room.zaloPhone || '0963159660').replace(/\D/g, '');
  return { phone: fallback, isOverridden: false };
}

export function buildZaloDeepLink(room: Room): string {
  const { phone } = getEffectiveZaloPhone(room);
  return `https://zalo.me/${phone}`;
}

export function buildZaloInquiryMessage(room: Room, estimatedMonthlyTotal?: number): string {
  const est = estimatedMonthlyTotal ?? computeDefaultMonthlyEstimate(room);
  return `Chào ${room.contactName || 'anh/chị'}, mình xem phòng ${room.roomCode} trên Nexus (${formatPriceVnd(
    room.monthlyPrice
  )}, dự kiến trọn gói ~${formatMoney(est)}/tháng, khu vực ${room.wardName}, cách ${room.landmarkShortName} ${formatDistance(
    room.distanceMeters
  )}). Cho mình xác nhận phòng còn trống và đặt lịch xem phòng nhé!`;
}

export function buildRoomShareUrl(room: Room): string {
  const cleanCode = normalizeCodeParam(room.roomCode);
  if (typeof window === 'undefined') return `#/phong/${cleanCode}`;
  return `${window.location.origin}${window.location.pathname}#/phong/${cleanCode}`;
}
