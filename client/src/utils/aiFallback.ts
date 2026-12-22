import type { Room, UserRole } from '../types';
import { formatDistance, formatMoney, formatPriceVnd } from './format';

export interface AiChatTurn {
  role: 'user' | 'model';
  text: string;
}

export interface AiChatReply {
  reply: string;
  recommendedRoomCodes: string[];
  source: 'gemini' | 'fallback';
  model?: string;
}

export function buildCompactRoomsSummary(rooms: Room[]) {
  return [...rooms]
    .sort((a, b) => (a.status === 'AVAILABLE' ? 0 : 1) - (b.status === 'AVAILABLE' ? 0 : 1))
    .slice(0, 45)
    .map((r) => ({
      roomCode: r.roomCode,
      title: r.title,
      status: r.status,
      monthlyPrice: r.monthlyPrice,
      electricityPrice: r.electricityPrice,
      waterPrice: r.waterPrice,
      waterBillingType: r.waterBillingType,
      areaSqm: r.areaSqm,
      distanceMeters: r.distanceMeters,
      wardName: r.wardName,
      landmarkShortName: r.landmarkShortName,
      amenities: r.amenities.map((a) => a.label),
    }));
}

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function parseMaxBudgetVnd(norm: string): number | null {
  const mMillion = norm.match(/(?:duoi|<=|toi da|tam|khoang|<)?\s*(\d+(?:[.,]\d+)?)\s*(?:tr|trieu|m\b)/);
  if (mMillion) {
    const val = Number(mMillion[1].replace(',', '.'));
    if (Number.isFinite(val) && val > 0 && val < 20) return Math.round(val * 1_000_000);
  }
  const mK = norm.match(/(\d{3,4})\s*k\b/);
  if (mK) {
    const val = Number(mK[1]) * 1000;
    if (val >= 500_000 && val <= 15_000_000) return val;
  }
  return null;
}

function parseMinArea(norm: string): number | null {
  const m = norm.match(/(\d{2})\s*m2/);
  if (!m) return null;
  const val = Number(m[1]);
  return val >= 10 && val <= 60 ? val : null;
}

export function buildLocalAiFallbackReply(
  message: string,
  rooms: Room[],
  userRole: UserRole | 'GUEST'
): AiChatReply {
  const norm = normalizeText(message);

  if (norm.includes('lua coc') || norm.includes('dat coc') || norm.includes('kinh nghiem') || norm.includes('luu y')) {
    return {
      source: 'fallback',
      recommendedRoomCodes: [],
      reply: [
        '**Kinh nghiệm thuê trọ an toàn trên Nexus:**',
        '• Tuyệt đối **không chuyển tiền cọc trước khi xem phòng trực tiếp** và kiểm tra công tơ điện/nước.',
        '• Dùng nút **Phiếu chốt giá cọc** trên trang chi tiết phòng rồi gửi Zalo để làm bằng chứng đối chiếu nếu chủ báo tăng giá sau này.',
        '• Ưu tiên các phòng có huy hiệu **Chính chủ xác thực** và điểm uy tín cao.',
      ].join('\n'),
    };
  }

  if (userRole === 'LANDLORD' && (norm.includes('vietqr') || norm.includes('hoa don') || norm.includes('thu tien'))) {
    return {
      source: 'fallback',
      recommendedRoomCodes: [],
      reply: [
        '**Hướng dẫn chốt hóa đơn & tạo mã VietQR cho Chủ trọ:**',
        '1. Vào mục **Kết nối Zalo** → nhập Ngân hàng, Số tài khoản và Tên chủ TK (không dấu) → bấm **Lưu cấu hình**.',
        '2. Sang mục **Thu tiền & Khách ở** → bấm **Tính tiền & Gửi Zalo** trên phòng đang thuê, nhập số điện/nước mới.',
        '3. Phiếu thu sẽ tự hiện nút **VietQR** và tự đồng bộ sang tài khoản của Khách thuê để họ quét chuyển khoản ngay.',
      ].join('\n'),
    };
  }

  if (userRole === 'ADMIN' && (norm.includes('duyet') || norm.includes('bao cao') || norm.includes('quy trinh'))) {
    return {
      source: 'fallback',
      recommendedRoomCodes: [],
      reply: [
        '**Quy trình vận hành nhanh cho Admin Nexus:**',
        '• Tab **Kiểm duyệt**: ưu tiên duyệt các phòng `Chờ duyệt` đã đủ ảnh + giá minh bạch; nếu ẩn tin nhớ nhập lý do rõ ràng để chủ trọ sửa.',
        '• Tab **Báo cáo**: xác minh phản ánh từ khách — nếu chủ báo sai thực tế, bấm **Phạt sai tin (-15đ & Ẩn)**.',
        '• Tab **Tài khoản**: kiểm tra hộp vàng **Yêu cầu Quên mật khẩu** để cấp lại MK 1 chạm.',
      ].join('\n'),
    };
  }

  const maxBudget = parseMaxBudgetVnd(norm);
  const minArea = parseMinArea(norm);
  const wantsAc = norm.includes('may lanh') || norm.includes('dieu hoa');
  const wantsLoft = norm.includes('gac lung') || norm.includes('gac');
  const wantsBalcony = norm.includes('ban cong') || norm.includes('cua so');
  const wantsPet = norm.includes('thu cung') || norm.includes('meo') || norm.includes('cho');
  const wantsCook = norm.includes('nau an') || norm.includes('bep');

  const available = rooms.filter((r) => r.status === 'AVAILABLE');
  const pool = available.length > 0 ? available : rooms;

  const scored = pool
    .map((room) => {
      let score = room.status === 'AVAILABLE' ? 20 : 0;
      const hay = normalizeText(
        `${room.roomCode} ${room.title} ${room.wardName} ${room.district} ${room.landmarkName} ${room.landmarkShortName} ${room.amenities.map((a) => a.label).join(' ')}`
      );

      if (maxBudget !== null) {
        if (room.monthlyPrice <= maxBudget) score += 25;
        else if (room.monthlyPrice <= maxBudget + 300_000) score += 5;
        else score -= 30;
      }
      if (minArea !== null) {
        score += room.areaSqm >= minArea ? 15 : -15;
      }
      if (wantsAc) score += room.amenities.some((a) => a.code === 'AIR_CONDITIONER') ? 20 : -10;
      if (wantsLoft) score += room.amenities.some((a) => a.code === 'MEZZANINE') ? 18 : -8;
      if (wantsBalcony) score += room.amenities.some((a) => a.code === 'BALCONY') ? 15 : -5;
      if (wantsPet) score += room.amenities.some((a) => a.code === 'PET_FRIENDLY') ? 20 : -15;
      if (wantsCook) score += room.amenities.some((a) => a.code === 'COOKING_ALLOWED') ? 15 : -5;

      const tokens = norm.split(/\s+/).filter((t) => t.length >= 3);
      for (const tk of tokens) {
        if (hay.includes(tk)) score += 7;
      }
      return { room, score };
    })
    .sort((a, b) => b.score - a.score || a.room.monthlyPrice - b.room.monthlyPrice);

  const top = scored.slice(0, 3).map((x) => x.room);
  if (top.length === 0) {
    return {
      source: 'fallback',
      recommendedRoomCodes: [],
      reply: 'Hiện chưa có dữ liệu phòng phù hợp. Bạn thử mở mục **Danh sách phòng** để lọc theo khu vực và mức giá nhé!',
    };
  }

  const criteria: string[] = [];
  if (maxBudget) criteria.push(`ngân sách ≤ ${formatMoney(maxBudget)}`);
  if (minArea) criteria.push(`diện tích ≥ ${minArea}m²`);
  if (wantsAc) criteria.push('có máy lạnh');
  if (wantsLoft) criteria.push('có gác lửng');
  if (wantsPet) criteria.push('cho nuôi thú cưng');

  const lines = [
    criteria.length > 0
      ? `Dựa trên nhu cầu (**${criteria.join(', ')}**), mình gợi ý ${top.length} phòng đang có trên Nexus:`
      : `Dưới đây là ${top.length} phòng nổi bật bạn có thể xem ngay:`,
    ...top.map(
      (r) =>
        `• **${r.roomCode}** — ${formatPriceVnd(r.monthlyPrice)} · ${r.areaSqm}m² · ${r.wardName} (gần ${r.landmarkShortName} ${formatDistance(r.distanceMeters)})`
    ),
    'Bấm trực tiếp vào thẻ phòng bên dưới để xem ảnh thật, tính trọn gói điện nước hoặc nhắn Zalo chủ trọ nhé!',
  ];

  return {
    source: 'fallback',
    recommendedRoomCodes: top.map((r) => r.roomCode),
    reply: lines.join('\n'),
  };
}
