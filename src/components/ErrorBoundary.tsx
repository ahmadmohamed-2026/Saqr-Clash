import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'حدث خطأ غير متوقع في التطبيق.',
    };
  }

  render() {
    if (this.state.hasError) {
      let friendlyMsg = 'حدث خطأ أثناء تحميل بياناتك أو تشغيل الساحة.';
      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendlyMsg = 'تعذر الوصول للبيانات بسبب صلاحيات الحساب. تأكد من تسجيل الدخول بحساب جوجل.';
      }
      return (
        <div className="fixed inset-0 z-50 bg-[#0b0e12] flex items-center justify-center p-4">
          <div className="bg-[#10151d] border border-rose-500/40 rounded-2xl max-w-md w-full p-6 text-center space-y-4 shadow-2xl">
            <div className="mx-auto w-12 h-12 rounded-full bg-rose-500/15 border border-rose-400/50 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-rose-400" />
            </div>
            <h2 className="text-lg font-extrabold text-white">تعذر إكمال العملية</h2>
            <p className="text-xs text-slate-300 leading-relaxed">{friendlyMsg}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>إعادة تحميل اللعبة</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
