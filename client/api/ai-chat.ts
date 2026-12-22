// Vercel Serverless Function: POST /api/ai-chat
// Keeps GEMINI_API_KEY strictly on the server side (Vercel Environment Variables) — never exposed to browser JS.

interface IncomingTurn {
  role?: string;
  text?: string;
}

interface IncomingRoomSummary {
  roomCode?: string;
  title?: string;
  status?: string;
  monthlyPrice?: number;
  electricityPrice?: number;
  waterPrice?: number;
  waterBillingType?: string;
  areaSqm?: number;
  distanceMeters?: number;
  wardName?: string;
  landmarkShortName?: string;
  amenities?: string[];
}

interface IncomingBody {
  message?: string;
  history?: IncomingTurn[];
  userRole?: string;
  currentPage?: string;
  roomsSummary?: IncomingRoomSummary[];
}

interface VercelRequest {
  method?: string;
  body?: IncomingBody | string;
}

interface VercelResponse {
  status: (code: number) => VercelResponse;
  json: (data: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ message: 'Method Not Allowed' });
    return;
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    res.status(200).json({
      fallback: true,
      reply: '',
      recommendedRoomCodes: [],
      source: 'unconfigured',
    });
    return;
  }

  let body: IncomingBody = {};
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
  } catch {
    res.status(400).json({ message: 'Payload JSON không hợp lệ.' });
    return;
  }

  const message = (body.message || '').trim().slice(0, 800);
  if (!message) {
    res.status(400).json({ message: 'Vui lòng nhập nội dung câu hỏi.' });
    return;
  }

  const rooms = Array.isArray(body.roomsSummary) ? body.roomsSummary.slice(0, 45) : [];
  const validCodes = new Set(
    rooms
      .map((r) => (r.roomCode || '').trim().toUpperCase())
      .filter(Boolean)
  );

  const catalogLines = rooms
    .map((r) => {
      const st = r.status === 'AVAILABLE' ? 'Còn trống' : 'Đã cọc';
      const wUnit = r.waterBillingType === 'PER_PERSON' ? 'đ/người' : 'đ/m3';
      const amText = Array.isArray(r.amenities) ? r.amenities.join(', ') : '';
      return `- ${r.roomCode} [${st}] | ${r.title} | ${r.wardName} | gần ${r.landmarkShortName} (${r.distanceMeters}m) | Giá ${Number(r.monthlyPrice || 0).toLocaleString('vi-VN')}đ | ${r.areaSqm}m2 | Điện ${Number(r.electricityPrice || 0).toLocaleString('vi-VN')}đ, Nước ${Number(r.waterPrice || 0).toLocaleString('vi-VN')}${wUnit} | Tiện ích: ${amText}`;
    })
    .join('\n');

  const role = (body.userRole || 'GUEST').toUpperCase();
  const systemInstruction = [
    'Bạn là Trợ lý AI chính thức của hệ thống **Phòng Trọ Nexus** (khu vực Biên Hòa, Đồng Nai & vùng lân cận).',
    `Vai trò người dùng hiện tại: ${role}. Trang hiện tại: ${body.currentPage || 'chung'}.`,
    '',
    'Nguyên tắc trả lời:',
    '1. Luôn trả lời bằng tiếng Việt tự nhiên, ngắn gọn, rõ ràng, thực tế (tối đa ~180 từ trừ khi người dùng hỏi chi tiết).',
    '2. CHỈ gợi ý các phòng có thật trong danh sách dữ liệu bên dưới — tuyệt đối không bịa mã phòng, giá hay địa chỉ.',
    '3. Ưu tiên tuyệt đối phòng [Còn trống]. Khi gợi ý phòng, LUÔN viết rõ mã phòng dạng `#P102` (có dấu `#`) kèm giá, khu vực và 1 lý do phù hợp để giao diện tự gắn thẻ phòng cho khách bấm xem.',
    '4. Khi khách hỏi tổng chi phí tháng, giải thích cách tính: Giá phòng + Điện + Nước + phí cố định, và nhắc khách dùng Phiếu chốt giá cọc, không chuyển tiền trước khi xem phòng.',
    '5. Nếu là LANDLORD (Chủ trọ): hỗ trợ viết mô tả phòng, tham khảo giá khu vực, hướng dẫn chốt hóa đơn & tạo VietQR.',
    '6. Nếu là ADMIN: hỗ trợ tổng hợp danh sách phòng, kiểm duyệt tin & xử lý báo cáo.',
    '',
    'DANH SÁCH PHÒNG THỰC TẾ TRÊN HỆ THỐNG:',
    catalogLines || '(Chưa có dữ liệu phòng)',
  ].join('\n');

  const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
  const contents: { role: 'user' | 'model'; parts: { text: string }[] }[] = [];
  for (const turn of history) {
    const t = (turn.text || '').trim();
    if (!t) continue;
    contents.push({
      role: turn.role === 'model' || turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: t.slice(0, 800) }],
    });
  }
  contents.push({ role: 'user', parts: [{ text: message }] });

  const model = (process.env.GEMINI_MODEL || 'gemini-3-flash-preview').trim();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 24_000);
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemInstruction }] },
        contents,
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 2048,
          thinkingConfig: { thinkingLevel: 'LOW' },
        },
      }),
    });
    clearTimeout(timer);

    if (!upstream.ok) {
      res.status(200).json({
        fallback: true,
        reply: '',
        recommendedRoomCodes: [],
        source: 'upstream_error',
      });
      return;
    }

    const data = (await upstream.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const reply = (data.candidates?.[0]?.content?.parts || [])
      .map((p) => p.text || '')
      .join('')
      .trim();

    if (!reply) {
      res.status(200).json({
        fallback: true,
        reply: '',
        recommendedRoomCodes: [],
        source: 'empty',
      });
      return;
    }

    const matches = reply.match(/#P\d{2,4}/gi) || [];
    const recommendedRoomCodes = Array.from(
      new Set(matches.map((m) => m.toUpperCase()).filter((c) => validCodes.size === 0 || validCodes.has(c)))
    ).slice(0, 4);

    res.status(200).json({
      fallback: false,
      reply,
      recommendedRoomCodes,
      model,
      source: 'gemini',
    });
  } catch {
    res.status(200).json({
      fallback: true,
      reply: '',
      recommendedRoomCodes: [],
      source: 'exception',
    });
  }
}
