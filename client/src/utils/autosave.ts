import { LabelItem, DrawingStroke, ShapeItem, ImagePatchItem, CutMaskItem, ZoomState } from '../types';

export interface HistoryEntry {
  labels: LabelItem[];
  strokes: DrawingStroke[];
  shapes?: ShapeItem[];
  patches?: ImagePatchItem[];
  cutMasks?: CutMaskItem[];
}

export interface AutosaveSession {
  imageName: string;
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  imageBlob?: Blob | null;
  labels: LabelItem[];
  strokes: DrawingStroke[];
  shapes?: ShapeItem[];
  patches?: ImagePatchItem[];
  cutMasks?: CutMaskItem[];
  history: HistoryEntry[];
  historyIndex: number;
  zoom: ZoomState;
  updatedAt: number;
}

export interface ImageDocument extends AutosaveSession {
  id: string;
}

export interface AutosaveWorkspace {
  activeDocId: string;
  documents: ImageDocument[];
  updatedAt: number;
}

const DB_NAME = 'image-labeller-autosave';
const DB_VERSION = 1;
const STORE_NAME = 'sessions';
const SESSION_KEY = 'current';
const WORKSPACE_KEY = 'workspace';
const MAX_HISTORY_ENTRIES = 50;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB'));
  });
}

function capHistory(
  history: HistoryEntry[],
  historyIndex: number
): { history: HistoryEntry[]; historyIndex: number } {
  if (history.length <= MAX_HISTORY_ENTRIES) {
    return { history, historyIndex };
  }
  const dropCount = history.length - MAX_HISTORY_ENTRIES;
  return {
    history: history.slice(dropCount),
    historyIndex: Math.max(0, historyIndex - dropCount),
  };
}

export async function saveAutosaveSession(session: AutosaveSession): Promise<void> {
  const capped = capHistory(session.history, session.historyIndex);
  const payload: AutosaveSession = {
    ...session,
    history: capped.history,
    historyIndex: capped.historyIndex,
    updatedAt: Date.now(),
  };

  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(payload, SESSION_KEY);
      req.onerror = () => reject(req.error || new Error('Failed to write autosave session'));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Autosave transaction failed'));
    });
  } finally {
    db.close();
  }
}

export async function loadAutosaveSession(): Promise<AutosaveSession | null> {
  try {
    const db = await openDatabase();
    try {
      return await new Promise<AutosaveSession | null>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(SESSION_KEY);
        req.onsuccess = () => resolve((req.result as AutosaveSession | undefined) ?? null);
        req.onerror = () => reject(req.error || new Error('Failed to read autosave session'));
      });
    } finally {
      db.close();
    }
  } catch (err) {
    console.warn('Could not load autosave session:', err);
    return null;
  }
}

export async function saveWorkspace(workspace: AutosaveWorkspace): Promise<void> {
  const sanitizedDocs = workspace.documents.map((doc) => {
    const capped = capHistory(doc.history, doc.historyIndex);
    return {
      ...doc,
      history: capped.history,
      historyIndex: capped.historyIndex,
    };
  });

  const payload: AutosaveWorkspace = {
    activeDocId: workspace.activeDocId,
    documents: sanitizedDocs,
    updatedAt: Date.now(),
  };

  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(payload, WORKSPACE_KEY);
      req.onerror = () => reject(req.error || new Error('Failed to write workspace'));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Workspace save transaction failed'));
    });
  } finally {
    db.close();
  }
}

export async function loadWorkspace(): Promise<AutosaveWorkspace | null> {
  try {
    const db = await openDatabase();
    try {
      const workspace = await new Promise<AutosaveWorkspace | null>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(WORKSPACE_KEY);
        req.onsuccess = () => resolve((req.result as AutosaveWorkspace | undefined) ?? null);
        req.onerror = () => reject(req.error || new Error('Failed to read workspace'));
      });

      if (workspace && workspace.documents && workspace.documents.length > 0) {
        return workspace;
      }

      // Migrate legacy single-session key if present
      const legacy = await new Promise<AutosaveSession | null>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(SESSION_KEY);
        req.onsuccess = () => resolve((req.result as AutosaveSession | undefined) ?? null);
        req.onerror = () => reject(req.error || new Error('Failed to read legacy session'));
      });

      if (legacy && (legacy.imageUrl || legacy.imageBlob)) {
        const docId = `doc-${legacy.updatedAt || Date.now()}`;
        return {
          activeDocId: docId,
          documents: [{ ...legacy, id: docId }],
          updatedAt: legacy.updatedAt || Date.now(),
        };
      }

      return null;
    } finally {
      db.close();
    }
  } catch (err) {
    console.warn('Could not load autosave workspace:', err);
    return null;
  }
}
