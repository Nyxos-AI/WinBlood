import type { Frame } from "../desktop/frames";

/** 0 is the window of Windows 11, 1 the one of WinBlood. */
export type Side = 0 | 1;

export interface Context {
  side: Side;
  /** What to open, if anything. */
  arg: unknown;
  close(): void;
  /** Calls `frame` for every picture while the window is open. */
  every(frame: Frame): void;
  /** Calls `action` when the window closes. */
  end(action: () => void): void;
}

export interface Keys {
  /** Says whether the key did something. */
  press?(e: KeyboardEvent): boolean;
  /** Ends what is going on. Says whether there was something. */
  stop?(): boolean;
}

export interface App {
  /** How large the window is, if it doesn't fill its place. */
  size?: "calc" | "find" | "snip";
  /** Is already running when it is opened. */
  live?: boolean;
  html: string;
  run(window: HTMLElement, context: Context): Keys | void;
}
