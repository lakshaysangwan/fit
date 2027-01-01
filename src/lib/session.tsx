import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { User } from "@shared/schemas";
import { api } from "./api";

/** Remembered so the app opens straight away, and offline. The server still checks the cookie on every request. */
const USER_KEY = "fit.user";
const UNCONFIRMED_KEY = "fit.unconfirmed";

/** Why nobody is signed in, when it was not simply "Sign out". */
export type SignOutReason = "expired" | "deleted";

/** Someone who has to open the link in our email before they can sign in. */
export interface Unconfirmed {
  email: string;
  /** False when they came from signing in: that sends no email. */
  isJustSent: boolean;
  /** Saves typing it again after opening the link. Gone after a reload, because it is never written down. */
  password?: string;
}

function readStored<T>(storage: Storage, key: string, mustHave: keyof T): T | null {
  try {
    const value = JSON.parse(storage.getItem(key) ?? "null") as T | null;
    return value?.[mustHave] ? value : null;
  } catch {
    return null;
  }
}

interface SessionValue {
  /** Undefined until the first check is done. */
  user: User | null | undefined;
  signOutReason: SignOutReason | null;
  unconfirmed: Unconfirmed | null;
  signedIn(user: User): void;
  /** `true` means the server ended the session. */
  signedOut(reason?: SignOutReason | true): void;
  waitForLink(unconfirmed: Unconfirmed): void;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(() => readStored<User>(localStorage, USER_KEY, "id") ?? undefined);
  const [signOutReason, setSignOutReason] = useState<SignOutReason | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(() => readStored<Unconfirmed>(sessionStorage, UNCONFIRMED_KEY, "email"));

  const signedIn = useCallback((next: User) => {
    localStorage.setItem(USER_KEY, JSON.stringify(next));
    sessionStorage.removeItem(UNCONFIRMED_KEY);
    setUnconfirmed(null);
    setSignOutReason(null);
    setUser(next);
  }, []);
  const signedOut = useCallback((reason?: SignOutReason | true) => {
    localStorage.removeItem(USER_KEY);
    setSignOutReason(reason === true ? "expired" : (reason ?? null));
    setUser(null);
  }, []);
  const waitForLink = useCallback(({ email, isJustSent, password }: Unconfirmed) => {
    sessionStorage.setItem(UNCONFIRMED_KEY, JSON.stringify({ email, isJustSent }));
    setUnconfirmed({ email, isJustSent, password });
  }, []);

  // No stored user does not mean no session: the browser may have cleared storage but kept the cookie.
  useEffect(() => {
    if (user !== undefined) return;
    // Someone may sign in before the answer is here. It is out of date then.
    let isStale = false;
    api<{ user: User }>("GET", "/auth/me").then(
      (res) => void (isStale || signedIn(res.user)),
      () => void (isStale || signedOut()),
    );
    return () => {
      isStale = true;
    };
  }, [user, signedIn, signedOut]);

  const value = useMemo(
    () => ({ user, signOutReason, unconfirmed, signedIn, signedOut, waitForLink }),
    [user, signOutReason, unconfirmed, signedIn, signedOut, waitForLink],
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession needs SessionProvider");
  return value;
}
