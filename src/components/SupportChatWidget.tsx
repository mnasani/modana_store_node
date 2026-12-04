import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
  Headphones,
  MessageCircle,
  RefreshCw,
  Send,
  User,
  X,
} from 'lucide-react';
import { SupportSession } from '../types';
import { apiRequest } from '../lib/api';

interface SupportChatWidgetProps {
  storeName: string;
}

const QUICK_REPLIES = [
  'ما هي تكلفة ومدة التوصيل؟',
  'ما هي كوبونات الخصم المتاحة؟',
  'كيف أستخدم نقاط الولاء؟',
  'ما هي سياسة الاستبدال والاسترجاع؟',
];

export function SupportChatWidget({ storeName }: SupportChatWidgetProps) {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState<SupportSession | null>(null);
  const [sessionKey, setSessionKey] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [profileSet, setProfileSet] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [switchingMode, setSwitchingMode] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const initOrLoadSession = useCallback(
    async (overrideKey?: string) => {
      setLoading(true);
      try {
        const res = await apiRequest<{ session: SupportSession }>('/api/support/sessions', {
          method: 'POST',
          body: {
            sessionKey: overrideKey || sessionKey || undefined,
            customerName: customerName.trim() || undefined,
            customerPhone: customerPhone.trim() || undefined,
          },
        });
        setSession(res.session);
        setSessionKey(res.session.sessionKey);
      } catch {
        // silent fallback
      } finally {
        setLoading(false);
      }
    },
    [sessionKey, customerName, customerPhone]
  );

  useEffect(() => {
    if (open && !session) {
      initOrLoadSession();
    }
  }, [open, session, initOrLoadSession]);

  // Poll for live human agent replies every 5 seconds while open
  useEffect(() => {
    if (!open || !sessionKey) return;
    const timer = window.setInterval(async () => {
      try {
        const res = await apiRequest<{ session: SupportSession }>(
          `/api/support/sessions/${encodeURIComponent(sessionKey)}`
        );
        setSession(res.session);
      } catch {
        // ignore transient polling error
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [open, sessionKey]);

  useEffect(() => {
    if (open) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [session?.messages?.length, open]);

  const sendMessage = async (text: string) => {
    const clean = text.trim();
    if (!clean || !sessionKey || sending) return;
    setSending(true);
    setInput('');
    try {
      const res = await apiRequest<{ session: SupportSession }>(
        `/api/support/sessions/${encodeURIComponent(sessionKey)}/messages`,
        {
          method: 'POST',
          body: {
            content: clean,
            customerName: customerName.trim() || undefined,
            customerPhone: customerPhone.trim() || undefined,
          },
        }
      );
      setSession(res.session);
    } catch {
      setInput(clean);
    } finally {
      setSending(false);
    }
  };

  const handleSwitchMode = async (nextMode: 'bot' | 'human') => {
    if (!sessionKey || switchingMode) return;
    setSwitchingMode(true);
    try {
      const res = await apiRequest<{ session: SupportSession }>(
        `/api/support/sessions/${encodeURIComponent(sessionKey)}/mode`,
        {
          method: 'PATCH',
          body: { mode: nextMode },
        }
      );
      setSession(res.session);
    } finally {
      setSwitchingMode(false);
    }
  };

  const isHumanMode = session?.mode === 'human';

  return (
    <div className="fixed bottom-5 left-5 z-40">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="دردشة الدعم المباشر"
          className="h-13 px-4 rounded-full bg-stone-900 hover:bg-rose-700 text-white shadow-xl border border-stone-700/60 flex items-center gap-2.5 transition cursor-pointer"
        >
          <MessageCircle className="w-5 h-5" />
          <span className="text-xs font-extrabold whitespace-nowrap">دردشة الدعم</span>
        </button>
      ) : (
        <div className="w-[350px] sm:w-[380px] max-w-[calc(100vw-2rem)] h-[540px] max-h-[82vh] bg-white rounded-2xl border border-stone-200 shadow-2xl flex flex-col overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3.5 bg-stone-900 text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-rose-700 flex items-center justify-center shrink-0">
                {isHumanMode ? (
                  <Headphones className="w-4.5 h-4.5 text-white" />
                ) : (
                  <Bot className="w-4.5 h-4.5 text-white" />
                )}
              </div>
              <div className="min-w-0">
                <h3 className="text-xs font-extrabold truncate">دعم متجر {storeName}</h3>
                <p className="text-[11px] text-stone-300 truncate">
                  {isHumanMode ? 'وضع الدردشة العادية مع موظف الدعم' : 'وضع الرد الآلي الفوري'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="إغلاق الدردشة"
              className="p-1.5 rounded-lg text-stone-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Mode Switch Bar */}
          <div className="px-3.5 py-2 bg-stone-50 border-b border-stone-200 flex items-center justify-between gap-2 shrink-0">
            <span className="text-[11px] font-bold text-stone-600">
              {isHumanMode ? 'متصل مع فريق خدمة العملاء' : 'يجيبك المساعد الآلي فوراً'}
            </span>
            <button
              type="button"
              disabled={switchingMode || !session}
              onClick={() => handleSwitchMode(isHumanMode ? 'bot' : 'human')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition inline-flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                isHumanMode
                  ? 'bg-stone-200 hover:bg-stone-300 text-stone-800'
                  : 'bg-rose-700 hover:bg-rose-800 text-white'
              }`}
            >
              {isHumanMode ? (
                <>
                  <Bot className="w-3.5 h-3.5" />
                  العودة للرد الآلي
                </>
              ) : (
                <>
                  <Headphones className="w-3.5 h-3.5" />
                  تحويل لدردشة عادية مع موظف
                </>
              )}
            </button>
          </div>

          {/* Optional Customer Identity Strip */}
          {!profileSet && (
            <div className="px-3.5 py-2.5 bg-amber-50/70 border-b border-amber-200/70 space-y-2 shrink-0">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="اسمك (اختياري)"
                  className="px-2.5 py-1.5 bg-white border border-stone-200 rounded-lg text-[11px] focus:outline-none focus:border-stone-900"
                />
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="رقم الهاتف (اختياري)"
                  className="px-2.5 py-1.5 bg-white border border-stone-200 rounded-lg text-[11px] font-mono focus:outline-none focus:border-stone-900"
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-stone-500">
                  أدخل بياناتك لحفظ سجل المحادثة مع الدعم
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setProfileSet(true);
                    if (sessionKey) {
                      initOrLoadSession(sessionKey);
                    }
                  }}
                  className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer"
                >
                  حفظ وإخفاء
                </button>
              </div>
            </div>
          )}

          {/* Messages History */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#FAF9F7]">
            {loading && !session ? (
              <div className="py-10 text-center text-xs text-stone-400">جارٍ فتح المحادثة...</div>
            ) : (
              (session?.messages || []).map((msg) => {
                const isCustomer = msg.sender === 'customer';
                const isAgent = msg.sender === 'agent';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isCustomer ? 'items-start' : 'items-end'}`}
                  >
                    <div className="flex items-center gap-1 mb-1 text-[10px] text-stone-400 font-semibold">
                      {isCustomer ? (
                        <User className="w-3 h-3" />
                      ) : isAgent ? (
                        <Headphones className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Bot className="w-3 h-3 text-rose-700" />
                      )}
                      <span>{msg.senderName}</span>
                    </div>
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        isCustomer
                          ? 'bg-stone-900 text-white rounded-tr-sm'
                          : isAgent
                            ? 'bg-emerald-50 border border-emerald-200 text-stone-900 rounded-tl-sm'
                            : 'bg-white border border-stone-200 text-stone-800 rounded-tl-sm'
                      }`}
                    >
                      {msg.content}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Replies (only in bot mode) */}
          {!isHumanMode && (
            <div className="px-3 py-2 bg-white border-t border-stone-100 flex items-center gap-1.5 overflow-x-auto shrink-0">
              {QUICK_REPLIES.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={sending}
                  onClick={() => sendMessage(q)}
                  className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 text-[11px] font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="p-3 bg-white border-t border-stone-200 flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                isHumanMode
                  ? 'اكتب رسالتك لموظف الدعم...'
                  : 'اكتب استفسارك للمساعد الآلي...'
              }
              className="flex-1 px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs focus:outline-none focus:border-stone-900"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="إرسال"
              className="w-9 h-9 rounded-xl bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white flex items-center justify-center transition shrink-0 cursor-pointer"
            >
              {sending ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
