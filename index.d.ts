import type { FullConfig, Page, PlaywrightTestConfig, TestType, PlaywrightTestArgs, PlaywrightTestOptions, PlaywrightWorkerArgs, PlaywrightWorkerOptions } from '@playwright/test';

export { expect } from '@playwright/test';

export interface ModuleManifest {
  id: string;
  title?: string;
  version?: string;
  [key: string]: unknown;
}

export interface JoinedUser {
  id: string;
  name: string;
  role: number;
}

export interface FoundryTestFixtures {
  /** Patterns for browser errors this test may raise without failing. */
  ignoreErrors: RegExp[];
  /** Open a new browser context logged in as a user (id or name); closed after the test. */
  joinAs: (user: string, password?: string) => Promise<Page>;
}

export interface FoundryWorkerFixtures {
  manifest: ModuleManifest;
  moduleId: string;
  errors: string[];
  /** Logged in as the world's first Gamemaster, module active. One login per worker. */
  gmPage: Page;
  /** Logged in as the world's first Player or Trusted Player, module active. One login per worker. */
  playerPage: Page;
}

export declare const test: TestType<
  PlaywrightTestArgs & PlaywrightTestOptions & FoundryTestFixtures,
  PlaywrightWorkerArgs & PlaywrightWorkerOptions & FoundryWorkerFixtures
>;

export declare function defineFoundryConfig(overrides?: PlaywrightTestConfig): PlaywrightTestConfig;
export declare function globalSetup(config: FullConfig): Promise<void>;

export declare function watchErrors(page: Page, manifest: Pick<ModuleManifest, 'id' | 'title'>, sink: string[], label: string): void;
export declare function readJoinScreen(page: Page): Promise<{ view: string | null; world: string | null; users: JoinedUser[] }>;
export declare function joinWorld(page: Page, user: string, password?: string): Promise<JoinedUser>;
export declare function joinAsFirstGm(page: Page): Promise<JoinedUser>;
export declare function joinAsFirstPlayer(page: Page): Promise<JoinedUser>;
/** Join as the world's Assistant GM, the user an agent takes beside a person who holds the Gamemaster. */
export declare function joinAsAssistant(page: Page): Promise<JoinedUser>;
export declare const ASSISTANT_NAME: string;
export declare function waitForGameReady(page: Page): Promise<void>;
export interface FoundryStatus { active: boolean; version: string; world?: string; system?: string; systemVersion?: string; users?: number; uptime?: number }
export declare function waitForActiveWorld(baseURL: string, options?: { timeout?: number }): Promise<FoundryStatus>;
export declare function waitForModuleActive(page: Page, moduleId: string): Promise<void>;
export declare function hideNotifications(page: Page): Promise<void>;

export declare const DEFAULT_PORT: number;
export declare const DEFAULT_WORLD: string;
export declare function foundryPort(env?: Record<string, string | undefined>): number;
export declare function testWorld(env?: Record<string, string | undefined>): string;
export declare function testSystem(env?: Record<string, string | undefined>): string | null;
export declare function readManifest(root?: string): ModuleManifest;
export declare function moduleId(root?: string): string;
