export function isFileOrElectronRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const proto = window.location?.protocol || '';
  const host = window.location?.host || '';
  const ua = window.navigator?.userAgent || '';
  return proto === 'file:' || !host || /\bElectron\b/i.test(ua);
}
