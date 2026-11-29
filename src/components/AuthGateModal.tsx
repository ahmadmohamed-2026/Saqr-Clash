import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  Check,
  Coins,
  Crosshair,
  KeyRound,
  LogIn,
  Mail,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { ANIMAL_AVATARS, DEFAULT_AVATAR_ID } from '../shared/avatars';
import { isFileOrElectronRuntime } from '../shared/runtimeEnv';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import { AvatarBadge } from './AvatarBadge';
import battleActionBackdrop from '../assets/images/battle_action_backdrop_1795820516350.jpg';

export async function compressAvatarFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('الملف ليس صورة صالحة.'));
      img.onload = () => {
        const size = 144;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('تعذر معالجة الصورة.'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

        let quality = 0.78;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 58000 && quality > 0.3) {
          quality -= 0.12;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > 62000) {
          reject(new Error('حجم الصورة كبير جداً حتى بعد الضغط، اختر صورة أصغر.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export const AuthGateModal: React.FC = () => {
  const {
    user,
    isOfflineSession,
    authLoading,
    profile,
    profileLoading,
    authError,
    clearAuthError,
    enterOfflineMode,
    signUpWithEmail,
    signInWithEmail,
    signInWithGoogle,
    signInWithFacebook,
    signInWithTikTok,
    updateIdentity,
  } = useFirebaseAuth();

  const isElectronOrFile = isFileOrElectronRuntime();
  const [enteredAuth, setEnteredAuth] = useState(false);
  const [authTab, setAuthTab] = useState<'signup' | 'login'>('signup');
  const [accountName, setAccountName] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [nameInput, setNameInput] = useState('');
  const [selectedAvatarId, setSelectedAvatarId] = useState<string>(DEFAULT_AVATAR_ID);
  const [customAvatarData, setCustomAvatarData] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (profile && !profile.nameConfirmed) {
      setNameInput((prev) => prev || profile.playerName);
      setSelectedAvatarId(profile.avatarId || DEFAULT_AVATAR_ID);
      setCustomAvatarData(profile.customAvatarData || '');
    }
  }, [profile]);

  if (authLoading || ((user || isOfflineSession) && profileLoading && !profile)) {
    return (
      <div className="fixed inset-0 z-50 bg-[#0b0e12] flex items-center justify-center p-4">
        <img
          src={battleActionBackdrop}
          alt="الساحة"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="relative bg-[#10151d]/95 border border-white/15 rounded-2xl px-8 py-6 text-center space-y-2 shadow-2xl">
          <div className="text-lg font-extrabold text-white">جاري تجهيز حسابك في الساحة...</div>
          <div className="text-xs text-slate-400">يتم تحميل عملاتك، صورتك، وأطقمك القتالية</div>
        </div>
      </div>
    );
  }

  // Stage 1 & 2: Standalone Splash Screen + Auth Gate (or instant Offline Play on Electron / file://)
  if (!user && !isOfflineSession) {
    const handleEmailSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (authBusy) return;
      setAuthBusy(true);
      try {
        if (authTab === 'signup') {
          await signUpWithEmail(accountName, emailInput, passwordInput);
        } else {
          await signInWithEmail(emailInput, passwordInput);
        }
      } finally {
        setAuthBusy(false);
      }
    };

    const runOAuth = async (fn: () => Promise<void>) => {
      if (authBusy) return;
      setAuthBusy(true);
      try {
        await fn();
      } finally {
        setAuthBusy(false);
      }
    };

    return (
      <div className="fixed inset-0 z-50 bg-[#0b0e12] flex items-center justify-center p-4 overflow-y-auto">
        <img
          src={battleActionBackdrop}
          alt="خلفية معركة الساحة"
          className="fixed inset-0 w-full h-full object-cover object-center"
        />
        <div className="fixed inset-0 bg-gradient-to-t from-[#090c10] via-[#090c10]/72 to-[#090c10]/55" />

        {!enteredAuth ? (
          <div className="relative z-10 max-w-xl w-full text-center space-y-6 py-8">
            <div className="mx-auto w-20 h-20 rounded-2xl bg-[#10151d]/92 border-2 border-amber-400/70 flex items-center justify-center shadow-2xl">
              <svg
                width="48"
                height="48"
                viewBox="0 0 42 42"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <polygon
                  points="21,2 39,11 35,33 21,40 7,33 3,11"
                  fill="#11161d"
                  stroke="#f59e0b"
                  strokeWidth="2"
                />
                <path d="M21 9L29 22H23.5L26 32L13 19H18.5L21 9Z" fill="#f59e0b" />
              </svg>
            </div>

            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-md bg-amber-500/20 border border-amber-400/45 text-amber-300 text-xs font-extrabold">
                <Crosshair className="w-3.5 h-3.5" />
                <span>لعبة البقاء والقتال الجماعي ثلاثية الأبعاد</span>
              </div>
              <h1 className="text-5xl sm:text-6xl font-black tracking-tight text-white drop-shadow-lg">
                الساحة
              </h1>
              <p className="text-sm sm:text-base text-slate-200 max-w-md mx-auto leading-relaxed">
                انزل الجزيرة العملاقة مع فريقك، قد المركبات الحربية، قاتل في المباني متعددة الأدوار وحقق النصر!
              </p>
            </div>

            <div className="bg-[#0e131a]/90 border border-amber-400/35 rounded-xl px-5 py-3 inline-flex items-center gap-2.5 text-xs sm:text-sm text-amber-300 font-bold shadow-lg">
              <Coins className="w-4 h-4 text-amber-400 shrink-0" />
              <span>هدية الترحيب الفورية: 600 عملة مجانية فور تسجيل الدخول</span>
            </div>

            <div className="pt-2 flex flex-col items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  clearAuthError();
                  if (isElectronOrFile) {
                    enterOfflineMode(undefined, false);
                  } else {
                    setEnteredAuth(true);
                  }
                }}
                className="mx-auto flex items-center justify-center gap-3 px-10 py-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-lg rounded-xl shadow-2xl transition-transform active:scale-95 cursor-pointer"
              >
                <Shield className="w-5 h-5" />
                <span>{isElectronOrFile ? 'العب الآن (وضع محلي كامل)' : 'دخول إلى الساحة'}</span>
              </button>

              {!isElectronOrFile && (
                <button
                  type="button"
                  onClick={() => enterOfflineMode(undefined, false)}
                  className="text-xs font-bold text-cyan-300 hover:text-cyan-200 underline underline-offset-4 cursor-pointer"
                >
                  أو العب أوفلاين (حساب محلي ببوتات بدون نت)
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="relative z-10 bg-[#0e131a]/95 border border-amber-400/35 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  clearAuthError();
                  setEnteredAuth(false);
                }}
                className="flex items-center gap-1 text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>رجوع</span>
              </button>
              <div className="text-base font-black text-white">تسجيل الدخول · الساحة</div>
              <span className="w-10" />
            </div>

            {/* Method 1 & 2 Toggle: Create Email Account vs Existing Email Login */}
            <div className="grid grid-cols-2 gap-1.5 bg-white/5 p-1 rounded-xl border border-white/10">
              <button
                type="button"
                onClick={() => {
                  clearAuthError();
                  setAuthTab('signup');
                }}
                className={`flex items-center justify-center gap-1.5 py-2 text-xs font-extrabold rounded-lg cursor-pointer transition-colors ${
                  authTab === 'signup' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>إنشاء حساب جديد</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  clearAuthError();
                  setAuthTab('login');
                }}
                className={`flex items-center justify-center gap-1.5 py-2 text-xs font-extrabold rounded-lg cursor-pointer transition-colors ${
                  authTab === 'login' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>حساب حالي</span>
              </button>
            </div>

            <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-2.5 text-right">
              {authTab === 'signup' && (
                <div>
                  <label className="block text-[11px] text-slate-300 font-semibold mb-1">
                    الاسم الأولي للحساب
                  </label>
                  <input
                    type="text"
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    maxLength={24}
                    placeholder="مثال: أحمد / الزعيم"
                    className="w-full bg-white/7 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white focus:outline-none focus:border-amber-400"
                    required
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] text-slate-300 font-semibold mb-1">
                  البريد الإلكتروني (Gmail / Email)
                </label>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    dir="ltr"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="name@gmail.com"
                    className="w-full bg-white/7 border border-white/15 rounded-xl pr-9 pl-3 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400 text-left"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-slate-300 font-semibold mb-1">
                  الرقم السري (كلمة المرور)
                </label>
                <div className="relative">
                  <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="password"
                    dir="ltr"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    minLength={6}
                    placeholder="••••••"
                    className="w-full bg-white/7 border border-white/15 rounded-xl pr-9 pl-3 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400 text-left"
                    required
                  />
                </div>
              </div>

              {authError && (
                <div className="text-xs text-rose-300 bg-rose-500/12 border border-rose-500/35 rounded-lg px-3 py-2 text-center">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-extrabold text-xs rounded-xl transition-colors cursor-pointer"
              >
                {authBusy
                  ? 'جاري التنفيذ...'
                  : authTab === 'signup'
                  ? 'إنشاء الحساب والدخول'
                  : 'تسجيل الدخول بالبريد'}
              </button>
            </form>

            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <div className="flex-1 h-[1px] bg-white/12" />
              <span>أو الدخول السريع عبر</span>
              <div className="flex-1 h-[1px] bg-white/12" />
            </div>

            {/* Method 3 & 4: Direct Gmail/Google + Facebook + TikTok */}
            <div className="space-y-2">
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void runOAuth(signInWithGoogle)}
                className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-900 font-extrabold text-xs rounded-xl transition-colors cursor-pointer"
              >
                <span className="font-black text-red-500 text-sm">G</span>
                <span>الدخول السريع بحساب Gmail / Google</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void runOAuth(signInWithFacebook)}
                  className="flex items-center justify-center gap-2 px-3 py-2.5 bg-[#1877F2] hover:bg-[#166fe5] disabled:opacity-50 text-white font-extrabold text-xs rounded-xl transition-colors cursor-pointer"
                >
                  <span className="font-black text-sm">f</span>
                  <span>Facebook</span>
                </button>

                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void runOAuth(signInWithTikTok)}
                  className="flex items-center justify-center gap-2 px-3 py-2.5 bg-[#161823] hover:bg-[#1f2230] border border-cyan-400/50 disabled:opacity-50 text-white font-extrabold text-xs rounded-xl transition-colors cursor-pointer"
                >
                  <span className="font-black text-cyan-300 text-sm">♪</span>
                  <span>TikTok</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => enterOfflineMode(undefined, false)}
                className="w-full py-2.5 bg-cyan-500/18 hover:bg-cyan-500/28 border border-cyan-400/50 text-cyan-200 font-extrabold text-xs rounded-xl transition-colors cursor-pointer"
              >
                اللعب أوفلاين فوراً (حساب محلي ببوتات بدون إنترنت)
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Stage 3: Independent Battle Display Name & Avatar Selection (Animal or Custom Photo)
  if (profile && !profile.nameConfirmed) {
    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      setLocalError(null);
      try {
        const compressed = await compressAvatarFile(file);
        setCustomAvatarData(compressed);
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : 'تعذر تحميل الصورة.');
      } finally {
        e.target.value = '';
      }
    };

    const handleConfirm = async (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = nameInput.trim();
      if (trimmed.length < 2) {
        setLocalError('يرجى كتابة اسم من حرفين على الأقل.');
        return;
      }
      setLocalError(null);
      setSubmitting(true);
      try {
        await updateIdentity(trimmed, selectedAvatarId, customAvatarData, true);
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="fixed inset-0 z-50 bg-[#0b0e12] flex items-center justify-center p-4 overflow-y-auto">
        <img
          src={battleActionBackdrop}
          alt="الساحة"
          className="fixed inset-0 w-full h-full object-cover opacity-30"
        />
        <div className="fixed inset-0 bg-[#090c10]/80" />

        <form
          onSubmit={(e) => void handleConfirm(e)}
          className="relative z-10 bg-[#10151d]/96 border border-amber-400/40 rounded-2xl max-w-lg w-full p-6 text-center space-y-4 shadow-2xl"
        >
          <div className="flex items-center justify-center gap-3">
            <AvatarBadge
              avatarId={selectedAvatarId}
              customAvatarData={customAvatarData}
              name={nameInput || 'مقاتل'}
              size="lg"
            />
            <div className="text-right">
              <div className="inline-flex items-center gap-1.5 text-emerald-400 text-xs font-bold">
                <UserCheck className="w-3.5 h-3.5" />
                <span>هوية المقاتل المستقلة في الساحة</span>
              </div>
              <h2 className="text-xl font-black text-white">اختر اسمك وصورتك</h2>
              <p className="text-[11px] text-slate-400">
                اختر أي اسم مختلف عن حساب {user?.email || 'دخولك المحلي'}، ويمكنك تغييره لاحقاً من اللوبي.
              </p>
            </div>
          </div>

          <input
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            maxLength={24}
            placeholder="مثال: الزعيم، سلطان، محمد..."
            className="w-full bg-white/8 border border-white/20 rounded-xl px-4 py-2.5 text-sm font-bold text-white text-center focus:outline-none focus:border-amber-400"
            autoFocus
          />

          <div className="text-right space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-amber-300">اختر صورة حيوان أو ارفع صورتك:</span>
              <div className="flex items-center gap-2">
                {customAvatarData && (
                  <button
                    type="button"
                    onClick={() => setCustomAvatarData('')}
                    className="flex items-center gap-1 px-2 py-1 text-[11px] bg-rose-500/18 text-rose-300 rounded-md cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>إزالة الصورة</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 rounded-md cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>رفع صورة خاصة</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleFileUpload(e)}
                  className="hidden"
                />
              </div>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {ANIMAL_AVATARS.map((av) => {
                const active = !customAvatarData && selectedAvatarId === av.id;
                return (
                  <button
                    key={av.id}
                    type="button"
                    onClick={() => {
                      setCustomAvatarData('');
                      setSelectedAvatarId(av.id);
                    }}
                    className={`flex flex-col items-center gap-1 p-1.5 rounded-xl border transition-colors cursor-pointer ${
                      active
                        ? 'bg-amber-500/18 border-amber-400 text-amber-200'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <AvatarBadge avatarId={av.id} size="sm" />
                    <span className="text-[10px] font-bold truncate w-full text-center">{av.nameAr}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {localError && <div className="text-xs text-rose-300">{localError}</div>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-extrabold text-sm rounded-xl transition-colors cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>{submitting ? 'جاري الحفظ...' : 'تأكيد الاسم والدخول إلى الساحة'}</span>
          </button>
        </form>
      </div>
    );
  }

  return null;
};
