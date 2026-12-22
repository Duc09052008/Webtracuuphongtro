import { Bot, ExternalLink, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { sendAiChatMessage } from '../api';
import type { AuthUser, Room } from '../types';
import type { AiChatTurn } from '../utils/aiFallback';
import { formatPriceVnd } from '../utils/format';

interface ChatMessage extends AiChatTurn {
  id: string;
  recommendedRoomCodes?: string[];
  source?: 'gemini' | 'fallback';
}

interface AiChatWidgetProps {
  currentUser: AuthUser | null;
  rooms: Room[];
  currentPage: string;
  hasBottomOverlay?: boolean;
  onOpenDetail: (room: Room) => void;
  onQuickZalo?: (room: Room) => void;
}

function renderFormattedLine(line: string) {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-extrabold text-[#0F172A]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function AiChatWidget({
  currentUser,
  rooms,
  currentPage,
  hasBottomOverlay = false,
  onOpenDetail,
  onQuickZalo,
}: AiChatWidgetProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [activeSource, setActiveSource] = useState<'gemini' | 'fallback' | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const userRole = currentUser?.role ?? 'GUEST';

  const quickPrompts = useMemo(() => {
    if (userRole === 'LANDLORD') {
      return [
        'Cách tạo hóa đơn điện nước & mã VietQR?',
        'Gợi ý mức giá phòng quanh KCN Amata',
        'Viết mẫu mô tả phòng trọ 20m² có gác lửng',
      ];
    }
    if (userRole === 'ADMIN') {
      return [
        'Tóm tắt quy trình duyệt tin & xử lý báo cáo',
        'Phòng nào đang trống giá tốt nhất hiện tại?',
      ];
    }
    return [
      'Tìm phòng dưới 2 triệu gần ĐH Lạc Hồng',
      'Phòng còn trống gần KCN Amata có gác lửng',
      'Tìm phòng có máy lạnh hoặc cho nuôi thú cưng',
      'Kinh nghiệm xem phòng & tránh lừa cọc',
    ];
  }, [userRole]);

  const roomByCode = useMemo(() => {
    const map = new Map<string, Room>();
    rooms.forEach((r) => map.set(r.roomCode.toUpperCase(), r));
    return map;
  }, [rooms]);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending, open]);

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
    };
    const nextHistory: AiChatTurn[] = [...messages, userMsg].map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const res = await sendAiChatMessage({
        message: text,
        history: nextHistory.slice(0, -1),
        rooms,
        userRole,
        currentPage,
      });
      setActiveSource(res.source);
      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: res.reply,
          recommendedRoomCodes: res.recommendedRoomCodes,
          source: res.source,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const bottomOffset = hasBottomOverlay ? 'bottom-20 sm:bottom-16' : 'bottom-5';

  return (
    <div className={`fixed right-4 sm:right-5 ${bottomOffset} z-50 flex flex-col items-end`}>
      {open && (
        <section
          aria-label="Hộp thoại Trợ lý AI Nexus"
          className="mb-3 w-[365px] max-w-[calc(100vw-24px)] h-[520px] max-h-[76vh] bg-white rounded-2xl border border-[#CBD5E1] shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 bg-[#0F766E] text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-[#CCFBF1]" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-sm font-extrabold truncate">Trợ lý AI Nexus</h2>
                  <span className="px-1.5 py-0.5 rounded-md bg-white/15 text-[10px] font-bold text-[#CCFBF1] shrink-0">
                    {activeSource === 'fallback' ? 'Tư vấn nhanh' : 'Gemini AI'}
                  </span>
                </div>
                <p className="text-[11px] text-[#CCFBF1]/90 truncate">
                  Tìm phòng thật · Tính chi phí · Tư vấn 24/7
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  title="Bắt đầu cuộc trò chuyện mới"
                  className="p-1.5 rounded-lg hover:bg-white/15 text-white/90 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Đóng Trợ lý AI"
                className="p-1.5 rounded-lg hover:bg-white/15 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Message List */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#F8FAFC]">
            {/* Welcome Card */}
            <div className="flex items-start gap-2">
              <div className="w-7 h-7 rounded-lg bg-[#CCFBF1] text-[#0F766E] flex items-center justify-center shrink-0 mt-0.5">
                <Bot className="w-4 h-4" />
              </div>
              <div className="bg-white border border-[#E2E8F0] rounded-2xl rounded-tl-sm px-3.5 py-2.5 text-xs text-[#334155] leading-relaxed shadow-2xs space-y-2">
                <p>
                  Xin chào
                  {currentUser ? (
                    <>
                      {' '}
                      <strong className="text-[#0F172A]">{currentUser.fullName.split(/[–-]/)[0].trim()}</strong>
                    </>
                  ) : null}
                  ! Mình là{' '}
                  <strong className="text-[#0F766E]">Trợ lý AI Nexus</strong> — bạn cứ nhắn khu vực, tầm giá hoặc tiện ích cần tìm (VD: <em>"phòng dưới 2tr gần Lạc Hồng có máy lạnh"</em>), mình lọc đúng phòng thật trên hệ thống ngay!
                </p>
                {messages.length === 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {quickPrompts.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendMessage(prompt)}
                        className="text-left px-2.5 py-1.5 rounded-xl bg-[#F0FDFA] hover:bg-[#CCFBF1] border border-[#99F6E4] text-[11px] font-semibold text-[#0F766E] transition-colors cursor-pointer"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              const codes = msg.recommendedRoomCodes ?? [];
              const matchedRooms = codes
                .map((code) => roomByCode.get(code.toUpperCase()))
                .filter((r): r is Room => Boolean(r));
              const extraCodes = codes.filter((code) => !roomByCode.has(code.toUpperCase()));

              return (
                <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs space-y-1 ${
                      isUser
                        ? 'bg-[#0F766E] text-white rounded-tr-sm'
                        : 'bg-white border border-[#E2E8F0] text-[#334155] rounded-tl-sm'
                    }`}
                  >
                    {msg.text.split('\n').map((line, i) =>
                      line.trim() ? (
                        <p key={i}>{isUser ? line : renderFormattedLine(line)}</p>
                      ) : (
                        <div key={i} className="h-1" />
                      )
                    )}
                  </div>

                  {/* Clickable Room Recommendation Cards */}
                  {!isUser && (matchedRooms.length > 0 || extraCodes.length > 0) && (
                    <div className="mt-2 w-[92%] space-y-1.5">
                      {matchedRooms.map((room) => (
                        <div
                          key={room.roomId}
                          className="bg-white rounded-xl border border-[#CBD5E1] hover:border-[#0F766E] p-2 flex items-center gap-2.5 shadow-2xs transition-colors"
                        >
                          <img
                            src={room.primaryImageUrl}
                            alt={room.title}
                            className="w-12 h-12 rounded-lg object-cover shrink-0 bg-slate-100"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="px-1.5 py-0.5 rounded bg-[#0F172A] text-white text-[10px] font-extrabold">
                                {room.roomCode}
                              </span>
                              <span
                                className={`text-[10px] font-bold ${
                                  room.status === 'AVAILABLE' ? 'text-[#15803D]' : 'text-[#DC2626]'
                                }`}
                              >
                                {room.status === 'AVAILABLE' ? 'Còn trống' : 'Đã cọc'}
                              </span>
                            </div>
                            <p className="text-xs font-bold text-[#0F172A] truncate mt-0.5">{room.title}</p>
                            <div className="text-[11px] text-[#475569] flex items-center justify-between gap-1">
                              <span className="font-extrabold text-[#0F766E]">{formatPriceVnd(room.monthlyPrice)}</span>
                              <span className="truncate">{room.wardName}</span>
                            </div>
                          </div>
                          <div className="flex flex-col gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                onOpenDetail(room);
                                setOpen(false);
                              }}
                              className="h-7 px-2 rounded-lg bg-[#0F766E] hover:bg-[#0D5E57] text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>Xem</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                            {onQuickZalo && room.status === 'AVAILABLE' && (
                              <button
                                type="button"
                                onClick={() => onQuickZalo(room)}
                                className="h-6 px-2 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-[#004EC4] text-[10px] font-bold cursor-pointer"
                              >
                                Zalo
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                      {extraCodes.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {extraCodes.map((code) => (
                            <button
                              key={code}
                              type="button"
                              onClick={() => {
                                onOpenDetail({ roomId: 0, roomCode: code } as Room);
                                setOpen(false);
                              }}
                              className="h-7 px-2.5 rounded-lg border border-[#99F6E4] bg-[#F0FDFA] hover:bg-[#CCFBF1] text-[#0F766E] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>Xem phòng {code}</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {sending && (
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-[#CCFBF1] text-[#0F766E] flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
                <div className="bg-white border border-[#E2E8F0] rounded-2xl rounded-tl-sm px-3.5 py-2.5 text-xs text-[#64748B] font-semibold">
                  Trợ lý AI đang tìm phòng phù hợp...
                </div>
              </div>
            )}
          </div>

          {/* Input Bar */}
          <form onSubmit={handleSubmit} className="p-2.5 bg-white border-t border-[#E2E8F0] flex items-center gap-2 shrink-0">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={800}
              placeholder="Hỏi tìm phòng, giá điện nước, khu vực..."
              className="flex-1 h-10 px-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:border-[#0F766E] outline-none text-xs text-[#0F172A]"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Gửi câu hỏi"
              className="h-10 w-10 rounded-xl bg-[#0F766E] hover:bg-[#0D5E57] disabled:opacity-45 text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>
      )}

      {/* Floating Toggle Pill */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="h-12 px-4 rounded-full bg-[#0F766E] hover:bg-[#0D5E57] text-white shadow-lg border border-white/20 flex items-center gap-2 font-extrabold text-xs sm:text-sm cursor-pointer transition-transform active:scale-95"
      >
        {open ? <X className="w-4 h-4" /> : <Sparkles className="w-4 h-4 text-[#99F6E4]" />}
        <span>{open ? 'Đóng AI' : 'Trợ lý AI'}</span>
      </button>
    </div>
  );
}
