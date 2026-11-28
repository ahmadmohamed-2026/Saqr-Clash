import React, { useState } from 'react';
import { Check, Download, Monitor, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { canNativeInstall, isInstalled, platform, triggerNativeInstall } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  const handleClick = async () => {
    if (canNativeInstall) {
      const ok = await triggerNativeInstall();
      if (ok) return;
    }
    setShowGuide(true);
  };

  if (isInstalled) {
    return (
      <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-xs font-bold">
        <Check className="w-3.5 h-3.5" />
        <span>التطبيق مثبّت</span>
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`flex items-center gap-1.5 rounded-lg font-bold transition-colors cursor-pointer whitespace-nowrap ${
          compact
            ? 'px-3 py-1.5 text-xs bg-white/10 hover:bg-white/18 border border-white/15 text-amber-300'
            : 'px-4 py-2 text-xs bg-amber-500/18 hover:bg-amber-500/28 border border-amber-400/50 text-amber-300'
        }`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>تحميل اللعبة (ويندوز / أندرويد / آيفون)</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="bg-[#0e1319] border border-white/15 rounded-xl p-5 max-w-md w-full text-right space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-2 text-white font-extrabold text-base">
                <Download className="w-4 h-4 text-amber-400" />
                <span>تثبيت اللعبة على جهازك</span>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-200 leading-relaxed">
              <div className={`p-3 rounded-lg border ${platform === 'windows' || platform === 'desktop' ? 'bg-amber-500/10 border-amber-400/40' : 'bg-white/4 border-white/10'}`}>
                <div className="flex items-center gap-2 font-bold text-amber-300 mb-1">
                  <Monitor className="w-4 h-4" />
                  <span>الكمبيوتر (ويندوز / ماك)</span>
                </div>
                <p className="text-slate-300">
                  افتح اللعبة في متصفح Chrome أو Edge ثم اضغط أيقونة التثبيت في شريط العنوان بالأعلى لتشغيلها كتطبيق ويندوز مستقل بملء الشاشة.
                </p>
              </div>

              <div className={`p-3 rounded-lg border ${platform === 'android' ? 'bg-amber-500/10 border-amber-400/40' : 'bg-white/4 border-white/10'}`}>
                <div className="flex items-center gap-2 font-bold text-emerald-300 mb-1">
                  <Smartphone className="w-4 h-4" />
                  <span>أندرويد</span>
                </div>
                <p className="text-slate-300">
                  من متصفح Chrome اضغط القائمة (⋮) بالأعلى ثم اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».
                </p>
              </div>

              <div className={`p-3 rounded-lg border ${platform === 'ios' ? 'bg-amber-500/10 border-amber-400/40' : 'bg-white/4 border-white/10'}`}>
                <div className="flex items-center gap-2 font-bold text-cyan-300 mb-1">
                  <Share className="w-4 h-4" />
                  <span>آيفون وآيباد (Safari)</span>
                </div>
                <p className="text-slate-300">
                  افتح الرابط في Safari، اضغط زر المشاركة بالأسفل، ثم اختر «إضافة إلى الشاشة الرئيسية» للعب كتطبيق كامل.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg cursor-pointer"
            >
              فهمت، إغلاق
            </button>
          </div>
        </div>
      )}
    </>
  );
};
