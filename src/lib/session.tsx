import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { User } from "@shared/schemas";
import { api } from "./api";
import { native } from "@/lib/native";
import { canBeGuest, GUEST, guestSignedIn, readGuest, startGuest } from "./guest";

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

function storedMemberId(): string | undefined {
  return readStored<User>(localStorage, USER_KEY, "id")?.id;
}

/** Who used the app last. Somebody whose session ended is not remembered here, and never turns into a guest. */
function rememberedUser(): User | undefined {
  const member = readStored<User>(localStorage, USER_KEY, "id");
  if (member) return member;
  return canBeGuest() && readGuest()?.state === "active" ? GUEST : undefined;
}

interface SessionValue {
  /** Undefined until the first check is done. */
  user: User | null | undefined;
  signOutReason: SignOutReason | null;
  /** True when this visit began with nobody signed in, as for someone who has never been here. */
  isNewcomer: boolean;
  unconfirmed: Unconfirmed | null;
  signedIn(user: User): void;
  /** Opens the app without an account. Everything stays on this device. */
  continueAsGuest(): void;
  /** `true` means the server ended the session. */
  signedOut(reason?: SignOutReason | true): Promise<void> | undefined;
  sessionEnded(expectedId: string, accountChanged: boolean): void;
  waitForLink(unconfirmed: Unconfirmed): void;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(rememberedUser);
  const [signOutReason, setSignOutReason] = useState<SignOutReason | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(() => readStored<Unconfirmed>(sessionStorage, UNCONFIRMED_KEY, "email"));

  const [isNewcomer, setNewcomer] = useState(false);

  const signedIn = useCallback((next: User) => {
    setNewcomer(false);
    localStorage.setItem(USER_KEY, JSON.stringify(next));
    guestSignedIn();
    sessionStorage.removeItem(UNCONFIRMED_KEY);
    setUnconfirmed(null);
    setSignOutReason(null);
    setUser(next);
  }, []);
  const continueAsGuest = useCallback(() => {
    startGuest();
    setSignOutReason(null);
    setUser(GUEST);
  }, []);
  const signedOut = useCallback((reason?: SignOutReason | true) => {
    const hadMember = storedMemberId() !== undefined;
    localStorage.removeItem(USER_KEY);
    setSignOutReason(reason === true ? "expired" : (reason ?? null));
    setUser(null);
    return hadMember ? native?.clearCachedExports() : undefined;
  }, []);
  const sessionEnded = useCallback((expectedId: string, accountChanged: boolean) => {
    if (storedMemberId() !== expectedId) {
      window.location.reload();
    } else if (accountChanged) {
      localStorage.removeItem(USER_KEY);
      window.location.reload();
    } else {
      void signedOut(true)?.catch(() => undefined);
    }
  }, [signedOut]);

  useEffect(() => {
    const expectedId = user?.id === GUEST.id ? undefined : user?.id;
    const onStorage = (event: StorageEvent) => {
      if (event.storageArea === localStorage && (event.key === USER_KEY || event.key === null) && storedMemberId() !== expectedId) {
        window.location.reload();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [user?.id]);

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
      () => {
        if (isStale) return;
        setNewcomer(true);
        void signedOut()?.catch(() => undefined);
      },
    );
    return () => {
      isStale = true;
    };
  }, [user, signedIn, signedOut]);

  const value = useMemo(
    () => ({ user, signOutReason, isNewcomer, unconfirmed, signedIn, continueAsGuest, signedOut, sessionEnded, waitForLink }),
    [user, signOutReason, isNewcomer, unconfirmed, signedIn, continueAsGuest, signedOut, sessionEnded, waitForLink],
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession needs SessionProvider");
  return value;
}
