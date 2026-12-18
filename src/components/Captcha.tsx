import { useCallback, useRef, useState } from "react";

/**
 * Cloudflare Turnstile, for Supabase Auth's CAPTCHA protection.
 *
 * Off until VITE_TURNSTILE_SITE_KEY is set (a public key, safe in the page).
 * Turn on CAPTCHA protection in Supabase only after the site is deployed with
 * that key, or every login and sign-up will be refused.
 */
export const TURNSTILE_SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() || "";

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface TurnstileApi {
  render(el: HTMLElement, opts: Record<string, unknown>): string;
  reset(id?: string): void;
  remove(id: string): void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<void> | null = null;
function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = SCRIPT_SRC;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => {
        scriptPromise = null;
        reject(new Error("Couldn't load the security check."));
      };
      document.head.appendChild(s);
    });
  }
  return scriptPromise;
}

/**
 * Returns the widget to render, the current token, and reset() to call after
 * each auth request (a token works only once).
 */
export function useCaptcha() {
  const enabled = TURNSTILE_SITE_KEY !== "";
  const [token, setToken] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const widgetId = useRef<string | null>(null);

  // A callback ref, so the widget re-attaches whenever its form is shown again.
  const container = useCallback(
    (el: HTMLDivElement | null) => {
      if (widgetId.current && window.turnstile) {
        window.turnstile.remove(widgetId.current);
        widgetId.current = null;
        setToken(null);
      }
      if (!el || !enabled) return;
      loadScript()
        .then(() => {
          if (!el.isConnected || !window.turnstile || widgetId.current) return;
          widgetId.current = window.turnstile.render(el, {
            sitekey: TURNSTILE_SITE_KEY,
            theme: "dark",
            size: "flexible",
            callback: (t: string) => setToken(t),
            "expired-callback": () => setToken(null),
            "error-callback": () => setToken(null),
          });
        })
        .catch(() => setFailed(true));
    },
    [enabled],
  );

  const reset = useCallback(() => {
    setToken(null);
    if (widgetId.current && window.turnstile) window.turnstile.reset(widgetId.current);
  }, []);

  const element = enabled ? (
    <div>
      <div ref={container} className="min-h-[65px]" />
      {failed && (
        <p className="mt-1 text-xs text-destructive">The security check didn't load. Check your connection or turn off content blockers, then reload.</p>
      )}
    </div>
  ) : null;

  /** Extra options for supabase.auth calls. */
  const authOptions = enabled && token ? { captchaToken: token } : {};
  const missing = enabled && !token;

  return { element, token, reset, authOptions, missing, enabled };
}

export const CAPTCHA_WAIT_MESSAGE = "Please wait for the security check to finish, then try again.";
