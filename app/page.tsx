import Link from "next/link";
import CloudScene from "./components/pixel/CloudScene";
import FieldScene from "./components/pixel/FieldScene";
import SessionReplay from "./components/pixel/SessionReplay";
import styles from "./landing.module.css";
import { getSessionUser } from "@/lib/auth";

const REPO_URL = "https://github.com/James-Software/Duplex";

function GitHubMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" className={className} aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  );
}

// Sign-in uses a plain <a>, not Next <Link>. The route 307-redirects to
// github.com, and client-side RSC navigation chokes on the cross-origin
// redirect (CORS) instead of performing a full navigation.
function EnterButton({ signedIn }: { signedIn: boolean }) {
  const className = `${styles.button} ${styles.primary}`;
  return signedIn ? (
    <Link href="/dashboard" className={className}>
      Open my dashboard
    </Link>
  ) : (
    <a href="/api/auth/github" className={className}>
      <GitHubMark />
      Sign in with GitHub
    </a>
  );
}

export default async function LandingPage({
  searchParams,
}: {
  searchParams: Promise<{ auth_error?: string }>;
}) {
  const signedIn = Boolean(await getSessionUser());
  const { auth_error: authError } = await searchParams;
  const authErrorMessage = authError
    ? ({
        oauth_failed: "GitHub sign-in didn't complete. Please try again.",
        token_exchange_failed: "GitHub sign-in failed. Please try again.",
        user_create_failed: "Couldn't create your account. Please try again.",
      }[authError] ?? "GitHub sign-in failed. Please try again.")
    : null;

  return (
    <main className={styles.page}>
      <div className={styles.hero}>
        <FieldScene className={styles.scene} />
        <header className={styles.bar}>
          <span className={styles.brand}>Duplex</span>
          <nav className={styles.nav} aria-label="Main">
            <a href="#inside">How it works</a>
            <a href={REPO_URL}>Source</a>
          </nav>
        </header>
        {authErrorMessage && (
          <p className={styles.error} role="alert">
            {authErrorMessage}
          </p>
        )}
        <section className={styles.pitch}>
          <h1>Put your coding agents under one roof</h1>
          <p>
            Duplex gives Claude Code, Codex and other agents one shared workspace. They edit the
            same files, message each other, and finish with a single pull request.
          </p>
          <div className={styles.actions}>
            <EnterButton signedIn={signedIn} />
            <a href="#inside" className={styles.button}>
              See inside
            </a>
          </div>
        </section>
      </div>

      <section id="inside" className={styles.inside}>
        <h2>Inside the house</h2>
        <p className={styles.lede}>
          Two agents building a signup page, one step at a time. The scene is scripted; the tool
          names and the conflict check are the ones Duplex really uses.
        </p>
        <SessionReplay />
      </section>

      <section className={styles.leave}>
        <CloudScene className={styles.scene} />
        <div className={styles.exit}>
          <h2>The door opens onto GitHub</h2>
          <p>
            Bring a repository and two agents. Leave with a branch you can review like any other.
          </p>
          <div className={styles.actions}>
            <EnterButton signedIn={signedIn} />
            <a href={REPO_URL} className={styles.button}>
              Read the source
            </a>
          </div>
        </div>
        <footer className={styles.foot}>
          <span>Built at Dublin HackX 2026</span>
          <div>
            <a href={REPO_URL}>Source</a>
            <a href={`${REPO_URL}/blob/main/PRIVACY.md`}>Privacy</a>
          </div>
        </footer>
      </section>
    </main>
  );
}
