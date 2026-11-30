useEffect(() => {
    if (isPureLocalFileRuntime() || isFileOrElectronRuntime()) return;
    void getRedirectResult(auth).catch((err) => {
      setAuthError(mapAuthErrorToArabic(err, 'Google'));
    });
  }, []);

  const signInWithOAuthProtected = useCallback(
    async (providerLabel: string, popupRunner: () => Promise<unknown>) => {
      setAuthError(null);
      if (isPureLocalFileRuntime()) {
        setAuthError(
          `تسجيل ${providerLabel} غير متاح في الوضع المحلي (file://)، استخدم تسجيل الهاتف أو زر الأوفلاين.`,
        );
        return;
      }

      const isCapacitorOrMobileWebView =
        typeof window !== 'undefined' &&
        (Boolean((window as unknown as { Capacitor?: unknown }).Capacitor) ||
          window.location.protocol === 'capacitor:' ||
          window.location.hostname === 'localhost');

      const provider =
        providerLabel.toLowerCase().includes('facebook')
          ? facebookProvider
          : providerLabel.toLowerCase().includes('tiktok')
          ? tiktokProvider
          : googleProvider;

      if (isCapacitorOrMobileWebView) {
        try {
          await signInWithRedirect(auth, provider);
          return;
        } catch (err) {
          setAuthError(mapAuthErrorToArabic(err, providerLabel));
          return;
        }
      }

      const timeoutMs = 4000;
      let timerId = 0;
      const inElectron = isFileOrElectronRuntime();
      try {
        if (inElectron) {
          await Promise.race([
            popupRunner(),
            new Promise<void>((resolve) => {
              timerId = window.setTimeout(() => {
                resolve();
              }, timeoutMs);
            }),
          ]);
        } else {
          await popupRunner();
        }
      } catch (err) {
        setAuthError(mapAuthErrorToArabic(err, providerLabel));
      } finally {
        if (timerId) window.clearTimeout(timerId);
      }
    },
    [],
  );
