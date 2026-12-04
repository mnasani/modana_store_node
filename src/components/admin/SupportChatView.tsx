import { useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Headphones,
  MessageSquare,
  Phone,
  RefreshCw,
  Send,
  User,
} from 'lucide-react';
import { SupportSession } from '../../types';
import { apiRequest } from '../../lib/api';

interface SupportChatViewProps {
  sessions: SupportSession[];
  getToken: () => Promise<string>;
  onDataChanged: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function SupportChatView({
  sessions,
  getToken,
  onDataChanged,
  onNotify,
}: SupportChatViewProps) {
  const [selectedId, setSelectedId] = useState<number | null>(sessions[0]?.id ?? null);
  const [filterMode, setFilterMode] = useState<'all' | 'human' | 'bot'>('all');
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    if (sessions.length > 0 && !sessions.some((s) => s.id === selectedId)) {
      setSelectedId(sessions[0].id);
    }
  }, [sessions, selectedId]);

  const filteredSessions = sessions.filter((s) =>
    filterMode === 'all' ? true : s.mode === filterMode
  );

  const activeSession =
    sessions.find((s) => s.id === selectedId) || filteredSessions[0] || null;

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession || !replyText.trim()) return;
    setSending(true);
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/support/sessions/${activeSession.id}/messages`, {
        method: 'POST',
        token,
        body: { content: replyText.trim() },
      });
      setReplyText('');
      onDataChanged();
      onNotify('تم إرسال الرد للعميل وتحويل المحادثة للدردشة المباشرة', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر إرسال الرد', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleUpdateSession = async (
    sessionId: number,
    payload: { mode?: 'bot' | 'human'; status?: 'open' | 'closed'; markRead?: boolean }
  ) => {
    setUpdating(true);
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/support/sessions/${sessionId}`, {
        method: 'PATCH',
        token,
        body: payload,
      });
      onDataChanged();
      if (payload.mode) {
        onNotify(
          payload.mode === 'human'
            ? 'تم تحويل المحادثة إلى وضع الدردشة العادية مع الموظف'
            : 'تمت إعادة المحادثة إلى وضع الرد الآلي',
          'success'
        );
      } else if (payload.status) {
        onNotify(
          payload.status === 'closed' ? 'تم إغلاق المحادثة' : 'تمت إعادة فتح المحادثة',
          'success'
        );
      }
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر تحديث المحادثة', 'error');
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[600px]">
      {/* Conversation History List */}
      <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden">
        <div className="p-4 border-b border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-rose-700" />
              سجل محادثات الدعم ({sessions.length})
            </h3>
            <button
              type="button"
              onClick={onDataChanged}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
              aria-label="تحديث المحادثات"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg text-[11px] font-bold">
            {(
              [
                ['all', 'الكل'],
                ['human', 'دردشة عادية'],
                ['bot', 'رد آلي'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterMode(key)}
                className={`py-1.5 rounded-md transition cursor-pointer ${
                  filterMode === key
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 max-h-[540px]">
          {filteredSessions.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              لا توجد محادثات ضمن هذا الفلتر حالياً
            </div>
          ) : (
            filteredSessions.map((sess) => {
              const lastMsg = sess.messages?.[sess.messages.length - 1];
              const isSelected = activeSession?.id === sess.id;
              return (
                <button
                  key={sess.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(sess.id);
                    if (sess.unreadAdminCount > 0) {
                      handleUpdateSession(sess.id, { markRead: true });
                    }
                  }}
                  className={`w-full text-right p-3.5 transition space-y-1.5 cursor-pointer ${
                    isSelected ? 'bg-rose-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-900 truncate">
                      {sess.customerName}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {sess.unreadAdminCount > 0 && (
                        <span className="min-w-5 h-5 px-1.5 rounded-full bg-rose-700 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                          {sess.unreadAdminCount}
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          sess.mode === 'human'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border border-slate-200'
                        }`}
                      >
                        {sess.mode === 'human' ? 'دردشة عادية' : 'رد آلي'}
                      </span>
                    </div>
                  </div>
                  {sess.customerPhone && (
                    <p className="text-[11px] font-mono text-slate-500 flex items-center gap-1">
                      <Phone className="w-3 h-3" />
                      {sess.customerPhone}
                    </p>
                  )}
                  <p className="text-[11px] text-slate-500 line-clamp-1">
                    {lastMsg ? lastMsg.content : 'محادثة جديدة'}
                  </p>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Active Conversation Panel */}
      <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden">
        {!activeSession ? (
          <div className="flex-1 flex flex-col items-center justify-center p-10 text-slate-400 space-y-2">
            <MessageSquare className="w-10 h-10 opacity-30" />
            <p className="text-sm font-bold text-slate-600">اختر محادثة لعرض السجل والرد</p>
          </div>
        ) : (
          <>
            <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">
                  {activeSession.customerName}
                </h4>
                <p className="text-[11px] text-slate-500">
                  {activeSession.customerPhone
                    ? `الهاتف: ${activeSession.customerPhone} · `
                    : ''}
                  الحالة:{' '}
                  <strong className="text-slate-800">
                    {activeSession.status === 'closed' ? 'مغلقة' : 'مفتوحة'}
                  </strong>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={updating}
                  onClick={() =>
                    handleUpdateSession(activeSession.id, {
                      mode: activeSession.mode === 'human' ? 'bot' : 'human',
                    })
                  }
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer ${
                    activeSession.mode === 'human'
                      ? 'bg-slate-200 hover:bg-slate-300 text-slate-900'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  }`}
                >
                  {activeSession.mode === 'human' ? (
                    <>
                      <Bot className="w-3.5 h-3.5" />
                      تحويل لوضع الرد الآلي
                    </>
                  ) : (
                    <>
                      <Headphones className="w-3.5 h-3.5" />
                      تحويل لوضع الدردشة العادية
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={updating}
                  onClick={() =>
                    handleUpdateSession(activeSession.id, {
                      status: activeSession.status === 'closed' ? 'open' : 'closed',
                    })
                  }
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:border-slate-900 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {activeSession.status === 'closed' ? 'إعادة فتح' : 'إغلاق المحادثة'}
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3.5 bg-[#F8FAFC] max-h-[440px]">
              {(activeSession.messages || []).map((msg) => {
                const isCustomer = msg.sender === 'customer';
                const isAgent = msg.sender === 'agent';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isCustomer ? 'items-start' : 'items-end'}`}
                  >
                    <div className="flex items-center gap-1.5 mb-1 text-[11px] text-slate-500 font-semibold">
                      {isCustomer ? (
                        <User className="w-3.5 h-3.5" />
                      ) : isAgent ? (
                        <Headphones className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Bot className="w-3.5 h-3.5 text-rose-700" />
                      )}
                      <span>{msg.senderName}</span>
                    </div>
                    <div
                      className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed ${
                        isCustomer
                          ? 'bg-white border border-slate-200 text-slate-900 rounded-tr-sm'
                          : isAgent
                            ? 'bg-slate-900 text-white rounded-tl-sm'
                            : 'bg-rose-50 border border-rose-200 text-rose-950 rounded-tl-sm'
                      }`}
                    >
                      {msg.content}
                    </div>
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={handleSendReply}
              className="p-4 border-t border-slate-200 bg-white flex items-center gap-2.5"
            >
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="اكتب ردك المباشر للعميل (سيتم تلقائياً تفعيل وضع الدردشة العادية)..."
                className="flex-1 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-slate-900"
              />
              <button
                type="submit"
                disabled={sending || !replyText.trim()}
                className="px-4 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              >
                <Send className="w-4 h-4" />
                {sending ? 'جارٍ الإرسال...' : 'إرسال الرد'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
