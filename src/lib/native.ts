/** What the server answered. `data` is null when that was not JSON. */
export interface Answer {
  status: number;
  data: unknown;
}

/** What the Android app can do that a web page cannot. */
export interface Native {
  /** Sends a request to the server from outside the page, with the session cookie. Rejects when there is no answer. */
  request(method: "GET" | "POST", path: string, body?: string): Promise<Answer>;
  buzz(pattern: number | number[]): void;
  /** The installed version, like "2.0.0". */
  version(): Promise<string>;
  /** Opens the phone's own sheet for saving or sending a file. */
  shareFile(name: string, text: string): Promise<void>;
  clearCachedExports(): Promise<void>;
  /** Calls `open` for each link to the website that opens the app. `isFirst` is the one the app was started with. */
  onLink(open: (page: string, isFirst: boolean) => void): void;
  /** When the rest in progress ends, or null without one. */
  setRestEnd(endsAt: number | null): void;
  /** Whether the phone was asked to ring for a rest that ended at this moment. */
  isRestAlerted(endsAt: number): boolean;
}

/** Null on the website. vite.android.config.ts puts native.android.ts in the place of this file. */
export const native = null as Native | null;
