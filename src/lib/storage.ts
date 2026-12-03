import { BUILT_IN_TEMPLATES, DEFAULT_PROJECT, type ProjectTemplate, type SavedProject, type TweetProject } from "@/lib/model";

interface WorkspaceData {
  projects: SavedProject[];
  templates: ProjectTemplate[];
  currentProjectId: string;
  currentProject: TweetProject;
}

const DATABASE_NAME = "postcraft-workspace";
const DATABASE_VERSION = 1;
const STORE_NAME = "workspace";
const WORKSPACE_KEY = "primary";
const FALLBACK_KEY = "postcraft-workspace-v1";

const initialWorkspace = (): WorkspaceData => ({
  projects: [],
  templates: BUILT_IN_TEMPLATES,
  currentProjectId: DEFAULT_PROJECT.id,
  currentProject: DEFAULT_PROJECT,
});

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is unavailable in this browser."));
      return;
    }
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open browser storage."));
  });
}

function readWorkspace(database: IDBDatabase): Promise<WorkspaceData | null> {
  return new Promise((resolve, reject) => {
    const request = database.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).get(WORKSPACE_KEY);
    request.onsuccess = () => resolve((request.result as WorkspaceData | undefined) ?? null);
    request.onerror = () => reject(request.error ?? new Error("Could not read saved projects."));
  });
}

function writeWorkspace(database: IDBDatabase, value: WorkspaceData): Promise<void> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put(value, WORKSPACE_KEY);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Could not save browser data."));
    transaction.onabort = () => reject(transaction.error ?? new Error("The browser storage transaction was aborted."));
  });
}

export async function loadWorkspace(): Promise<WorkspaceData> {
  try {
    const database = await openDatabase();
    const stored = await readWorkspace(database);
    database.close();
    if (stored) return { ...initialWorkspace(), ...stored };
  } catch {
    try {
      const stored = localStorage.getItem(FALLBACK_KEY);
      if (stored) return { ...initialWorkspace(), ...(JSON.parse(stored) as Partial<WorkspaceData>) };
    } catch {
      // The editor can still run for this session when browser storage is disabled.
    }
  }
  return initialWorkspace();
}

export async function saveWorkspace(value: WorkspaceData): Promise<{ durable: boolean }> {
  try {
    const database = await openDatabase();
    await writeWorkspace(database, value);
    database.close();
    return { durable: true };
  } catch (error) {
    try {
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(value));
      return { durable: false };
    } catch (fallbackError) {
      const message = fallbackError instanceof DOMException && fallbackError.name === "QuotaExceededError"
        ? "Browser storage is full. Remove some large images or saved projects to continue saving."
        : error instanceof Error ? error.message : "Browser storage is unavailable.";
      throw new Error(message);
    }
  }
}

export type { WorkspaceData };
