import React, { useState, useRef, useEffect } from "react";
import { SignIn, SignUp } from "@clerk/clerk-react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { PaperDoll } from "@/components/paperdoll/PaperDoll";
import { FIRST_LOOK, type DollLook } from "@/components/paperdoll/dollLook";
import { PaperVista } from "@/components/popup/PaperVista";
import { FREE_TRIAL_DAYS, FREE_TRIAL_QUOTAS } from "@/constants/planCatalog";
import { useMediaQuery } from "@/hooks/use-media-query";
import "./AuthScreen.css";
import { useAndroidSSO } from '../../platform/auth';
import LegalFooterLinks from '../Legal/LegalFooterLinks';

/**
 * Clerk's <SignIn>/<SignUp> widgets mount asynchronously, leaving an empty
 * gap until their JS initialises. We show a branded loader inside the mount
 * area and fade it out the moment Clerk paints its real form, so the user
 * never stares at blank space.
 *
 * The widget stays invisible while the loader is up and the loader is removed
 * from the DOM once it has faded — the two must never be visible at once, or
 * the spinner/skeletons sit on top of the input fields.
 */

/* Any real interactive element inside the mount area means Clerk has painted.
   Kept deliberately broad (plain input/button too) so a Clerk class rename
   can't strand the loader on top of a working form. */
const CLERK_READY_SELECTOR =
  'input, button, [class*="cl-formButtonPrimary"], [class*="cl-socialButtonsBlockButton"], [class*="cl-formFieldInput"]';
const clerkAppearance = {
  variables: {
    colorPrimary: "#B95134",
    colorBackground: "transparent",
    colorText: "#3E281F",
    colorTextSecondary: "#786052",
    colorInputBackground: "#FFFFFF",
    colorInputText: "#3E281F",
    colorNeutral: "#3E281F",
    borderRadius: "12px",
    fontFamily: "var(--talea-font-ui)",
  },
  elements: {
    rootBox: { width: "100%" },
    card: {
      boxShadow: "none",
      border: "none",
      background: "transparent",
      padding: 0,
      width: "100%",
    },
    header: { display: "none" },
    footer: {
      background: "transparent",
      "& a": { color: "#9D4026" },
    },
    /* We render our own German mode toggle below the widget — Clerk's English
       "Don't have an account? Sign up" would duplicate it (and its link only
       changes the hash, not our `mode` state). */
    footerAction: { display: "none" },
    socialButtonsBlockButton: {
      background: "#FFFFFF",
      border: "1px solid #CDB59F",
      color: "#3E281F",
      "&:hover": {
        background: "#FFF7EC",
        borderColor: "#B95134",
      },
    },
    dividerLine: { background: "#E4D3C4" },
    dividerText: { color: "#786052" },
    formFieldInput: {
      background: "#FFFFFF",
      border: "1px solid #CDB59F",
      color: "#3E281F",
    },
    formButtonPrimary: {
      background: "#B95134",
      color: "#FFF7EC",
      fontWeight: 700,
      textTransform: "none" as const,
      "&:hover": { background: "#9D4026" },
    },
    footerActionLink: { color: "#9D4026" },
  },
} as const;

type Mode = "signin" | "signup";

/** What the start page hands over; nothing of it is stored anywhere. */
interface FromStartPage { owner?: string; look?: DollLook }

/** The page opposite the form: whose book this is, and who is waiting in it. */
const Frontispiece: React.FC<{ mode: Mode; owner?: string; look: DollLook }> = ({ mode, owner, look }) => (
  <div className="auth-front" data-mode={mode}>
    <div className="auth-plate">
      <span>Dieses Buch gehört</span>
      <strong className="talea-hand">{owner || "euch"}</strong>
    </div>
    <div className="auth-vista">
      <PaperVista world={mode === "signin" ? "town" : "meadow"} seed={`auth-${mode}`} />
      <PaperDoll look={look} still className="auth-doll" />
    </div>
  </div>
);

const AuthScreen: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { owner, look = FIRST_LOOK } = (useLocation().state ?? {}) as FromStartPage;
  const phone = useMediaQuery("(max-width: 899px)");
  const [mode, setMode] = useState<Mode>(() =>
    searchParams.get("mode") === "signup" || window.location.hash.startsWith("#register")
      ? "signup"
      : "signin"
  );
  /* The board swings open once. Until then it shows the page the visitor came for. */
  const [opened, setOpened] = useState(false);
  const [clerkReady, setClerkReady] = useState(false);
  useAndroidSSO(setMode);
  const [loaderMounted, setLoaderMounted] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  /* A tab in the background plays no animation, so the board never waits for one. */
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setOpened(true), still ? 0 : 1900);
    return () => window.clearTimeout(timer);
  }, []);

  /* Fade the loader out once Clerk paints its widget into the mount area. */
  useEffect(() => {
    setClerkReady(false);
    setLoaderMounted(true);
    setLoadError(false);
    const wrap = wrapRef.current;
    if (!wrap) return;

    let done = false;
    const finish = () => {
      done = true;
      setLoadError(false);
      setClerkReady(true);
    };

    const check = () => {
      if (done) return true;
      if (wrap.querySelector(CLERK_READY_SELECTOR)) {
        finish();
        return true;
      }
      return false;
    };

    if (check()) return;

    const observer = new MutationObserver(() => {
      if (check()) observer.disconnect();
    });
    observer.observe(wrap, { childList: true, subtree: true });
    /* Poll as well: attribute-only paints (Clerk swapping its own skeleton for
       the form) don't always trigger the childList observer. */
    const poll = window.setInterval(() => {
      if (check()) window.clearInterval(poll);
    }, 150);
    // Keep watching after a slow load so a late Clerk form can recover by itself.
    const fallback = window.setTimeout(() => {
      if (!done) setLoadError(true);
    }, 12000);

    return () => {
      observer.disconnect();
      window.clearInterval(poll);
      window.clearTimeout(fallback);
    };
  }, [mode]);

  /* Unmount the loader after its fade so it can never sit over the form. */
  useEffect(() => {
    if (!clerkReady) return;
    const t = window.setTimeout(() => setLoaderMounted(false), 400);
    return () => window.clearTimeout(t);
  }, [clerkReady]);

  return (
    <div className="auth-root" data-cloth="brick" data-mode={mode} data-opened={opened || undefined}>
      <button type="button" className="auth-back" onClick={() => navigate("/")}>
        <ArrowLeft size={18} aria-hidden="true" /> Zurück
      </button>

      <main className="auth-book">
        <div className="auth-boards" aria-hidden="true" />

        <div className="auth-page">
          <div className="auth-head">
            {phone && <div className="auth-strip" aria-hidden="true"><Frontispiece mode={mode} owner={owner} look={look} /></div>}
            <img className="auth-logo" src="/brand/talea-horizontal-compact.svg" alt="Talea" width="160" height="52" />
            <h1 className="auth-title">{mode === "signin" ? "Willkommen zurück." : "Seite eins."}</h1>
            <p className="auth-subtitle">
              {mode === "signin"
                ? "Eure Geschichten liegen noch genau da, wo ihr sie gelassen habt."
                : `Ein Konto für die ganze Familie. In den ersten ${FREE_TRIAL_DAYS} Tagen sind ${FREE_TRIAL_QUOTAS.stories}\u00A0Geschichten und ${FREE_TRIAL_QUOTAS.dokus}\u00A0Dokus dabei, ohne Bezahlabo.`}
            </p>
          </div>

          <div className={`auth-clerk-wrap${clerkReady ? " is-ready" : ""}`} aria-busy={!clerkReady && !loadError}>
            {/* Branded loader — visible until Clerk's widget mounts, then removed */}
            {loaderMounted && !loadError && (
              <div className={`auth-loading${clerkReady ? " is-hidden" : ""}`} role="status" aria-live="polite" aria-hidden={clerkReady}>
                <span>Anmeldung wird geladen…</span>
                <i className="talea-shimmer" /><i className="talea-shimmer" /><i className="talea-shimmer" />
              </div>
            )}

            {loadError && (
              <div className="auth-load-error" role="alert">
                <p>Die Anmeldung braucht gerade länger als erwartet.</p>
                <span>Prüfe deine Verbindung und lade die Seite erneut.</span>
                <button type="button" onClick={() => window.location.reload()}>
                  <RefreshCw size={16} aria-hidden="true" /> Erneut laden
                </button>
              </div>
            )}

            {/* Readiness checks only inspect Clerk, never the retry button above. */}
            <div className="auth-widget-mount" ref={wrapRef}>
            {mode === "signin" ? (
              <SignIn
                appearance={clerkAppearance}
                routing="hash"
                signUpUrl="/auth#register"
                forceRedirectUrl="/"
                redirectUrl="/"
              />
            ) : (
              <SignUp
                appearance={clerkAppearance}
                routing="hash"
                signInUrl="/auth#login"
                forceRedirectUrl="/"
                redirectUrl="/"
              />
            )}
            </div>
          </div>

          <div className="auth-toggle">
            {mode === "signin" ? "Noch kein Konto?" : "Schon ein Konto?"}
            <button
              type="button"
              onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
            >
              {mode === "signin" ? "Jetzt registrieren" : "Anmelden"}
            </button>
          </div>
          <LegalFooterLinks className="auth-legal-links" />
        </div>

        {/* The leaf between the two pages: it lies on the right for signing in and on the left for signing up. */}
        {!phone && (
          <div className="auth-leaf" aria-hidden="true">
            <div className="auth-face" />
            <div className="auth-face auth-face--back"><Frontispiece mode="signup" owner={owner} look={look} /></div>
          </div>
        )}
        <div className="auth-lid" aria-hidden="true" onAnimationEnd={(event) => { if (event.target === event.currentTarget) setOpened(true); }}>
          <div className="auth-face auth-cover">
            <span>Dieses Buch gehört</span>
            <strong className="talea-hand">{owner || "euch"}</strong>
          </div>
          <div className="auth-face auth-face--back">{!phone && <Frontispiece mode={opened ? "signin" : mode} owner={owner} look={look} />}</div>
        </div>
      </main>
    </div>
  );
};

export default AuthScreen;
