import { useState } from 'react';
import { ArrowRight, KeyRound, Lock, ShieldCheck, User, UserPlus } from 'lucide-react';
import { BRAND_LOGO } from '../types';

interface AdminLoginViewProps {
  storeName: string;
  hasAdminAccount: boolean;
  envAdminConfigured: boolean;
  checkingStatus: boolean;
  loading: boolean;
  error: string | null;
  onLogin: (username: string, password: string) => Promise<void>;
  onSetupAdmin: (data: { username: string; password: string; fullName: string }) => Promise<void>;
  onBackToStore: () => void;
}

export function AdminLoginView({
  storeName,
  hasAdminAccount,
  envAdminConfigured,
  checkingStatus,
  loading,
  error,
  onLogin,
  onSetupAdmin,
  onBackToStore,
}: AdminLoginViewProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const isFirstRunSetup = !checkingStatus && !hasAdminAccount && !envAdminConfigured;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (isFirstRunSetup) {
      if (password.length < 6) {
        setLocalError('كلمة المرور يجب أن تكون 6 أحرف على الأقل.');
        return;
      }
      if (password !== confirmPassword) {
        setLocalError('كلمتا المرور غير متطابقتين.');
        return;
      }
      await onSetupAdmin({
        username: username.trim(),
        password,
        fullName: fullName.trim() || 'المدير العام',
      });
      return;
    }

    await onLogin(username.trim(), password);
  };

  const activeError = localError || error;

  return (
    <div className="min-h-screen bg-[#F8F7F5] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-stone-200 shadow-lg p-7 sm:p-8 space-y-6">
        <div className="text-center space-y-2.5">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-stone-50 border border-stone-200 flex items-center justify-center p-2">
            <img
              src={BRAND_LOGO}
              alt={`شعار ${storeName}`}
              className="w-full h-full object-contain"
            />
          </div>
          <h1 className="text-xl font-extrabold text-stone-950">
            {isFirstRunSetup ? `إعداد حساب المدير العام — ${storeName}` : `بوابة إدارة ${storeName}`}
          </h1>
          <p className="text-xs text-stone-500 leading-relaxed">
            {isFirstRunSetup
              ? 'قم بإنشاء حساب المدير العام الأول (اسم المستخدم وكلمة المرور) للتحكم في المتجر وإدارة حسابات وصلاحيات الموظفين.'
              : 'سجّل الدخول باسم المستخدم وكلمة المرور للوصول إلى نقطة البيع والمخزون والتقارير حسب صلاحيات حسابك.'}
          </p>
        </div>

        {checkingStatus ? (
          <div className="py-8 text-center text-xs text-stone-500">جارٍ التحقق من حالة الحسابات...</div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {isFirstRunSetup && (
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1.5">
                  الاسم الكامل للمدير
                </label>
                <div className="relative">
                  <ShieldCheck className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="مثال: أحمد المنصور"
                    className="w-full pr-9 pl-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs focus:outline-none focus:border-stone-900"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1.5">
                اسم المستخدم (Username)
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  dir="ltr"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  className="w-full pr-9 pl-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-mono text-left focus:outline-none focus:border-stone-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1.5">
                كلمة المرور (Password)
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="password"
                  dir="ltr"
                  required
                  minLength={isFirstRunSetup ? 6 : 1}
                  autoComplete={isFirstRunSetup ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pr-9 pl-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-mono text-left focus:outline-none focus:border-stone-900"
                />
              </div>
            </div>

            {isFirstRunSetup && (
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1.5">
                  تأكيد كلمة المرور
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="password"
                    dir="ltr"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pr-9 pl-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-mono text-left focus:outline-none focus:border-stone-900"
                  />
                </div>
              </div>
            )}

            {activeError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold leading-relaxed"
              >
                {activeError}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-xl bg-stone-900 hover:bg-rose-700 disabled:opacity-60 text-white font-bold text-xs transition flex items-center justify-center gap-2 cursor-pointer"
            >
              {isFirstRunSetup ? (
                <>
                  <UserPlus className="w-4 h-4" />
                  {loading ? 'جارٍ إنشاء الحساب...' : 'إنشاء حساب المدير العام والدخول'}
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  {loading ? 'جارٍ التحقق...' : 'تسجيل الدخول إلى لوحة التحكم'}
                </>
              )}
            </button>
          </form>
        )}

        <div className="pt-4 border-t border-stone-100 flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={onBackToStore}
            className="text-stone-600 hover:text-stone-950 font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            العودة إلى المتجر
          </button>
          <span className="text-[11px] text-stone-400">دخول محمي بصلاحيات مخصصة</span>
        </div>
      </div>
    </div>
  );
}
