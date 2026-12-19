export interface PokiSdkLike {
  init?: () => Promise<void>;
  gameLoadingFinished?: () => void;
  gameplayStart?: () => void;
  gameplayStop?: () => void;
  commercialBreak?: (onStart?: () => void) => Promise<void>;
}

declare global {
  interface Window {
    PokiSDK?: PokiSdkLike;
    __POKI_READY__?: boolean;
    __POKI_BLOCKED__?: boolean;
  }
}

export interface AdBreakHooks {
  onPauseForAd: () => void;
  onResumeAfterAd: () => void;
}

export interface PortalController {
  gameLoadingFinished: () => void;
  gameplayStart: () => void;
  gameplayStop: () => void;
  runCommercialBreak: (hooks: AdBreakHooks) => Promise<void>;
  isAdActive: () => boolean;
  isGameplayActive: () => boolean;
}

export function createPortalController(getSdk: () => PokiSdkLike | undefined): PortalController {
  let loadingFinishedSent = false;
  let gameplayActive = false;
  let adActive = false;

  const gameLoadingFinished = () => {
    if (loadingFinishedSent) return;
    loadingFinishedSent = true;
    try {
      getSdk()?.gameLoadingFinished?.();
    } catch {
      // Safe fallback when SDK is blocked or unavailable
    }
  };

  const gameplayStart = () => {
    if (gameplayActive || adActive) return;
    gameplayActive = true;
    try {
      getSdk()?.gameplayStart?.();
    } catch {
      // Safe fallback
    }
  };

  const gameplayStop = () => {
    if (!gameplayActive) return;
    gameplayActive = false;
    try {
      getSdk()?.gameplayStop?.();
    } catch {
      // Safe fallback
    }
  };

  const runCommercialBreak = async (hooks: AdBreakHooks): Promise<void> => {
    if (adActive) return;
    adActive = true;
    gameplayStop();
    hooks.onPauseForAd();

    try {
      const sdk = getSdk();
      if (sdk && typeof sdk.commercialBreak === 'function') {
        await sdk.commercialBreak(() => {
          hooks.onPauseForAd();
        });
      }
    } catch {
      // Always continue cleanly even if the ad errors or is blocked
    } finally {
      adActive = false;
      hooks.onResumeAfterAd();
    }
  };

  return {
    gameLoadingFinished,
    gameplayStart,
    gameplayStop,
    runCommercialBreak,
    isAdActive: () => adActive,
    isGameplayActive: () => gameplayActive,
  };
}

export const pokiPortal = createPortalController(() => {
  if (typeof window === 'undefined') return undefined;
  return window.PokiSDK;
});
