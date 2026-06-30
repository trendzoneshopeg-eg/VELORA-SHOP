// Safe LocalStorage and SessionStorage utility to prevent SecurityError inside iframe / cookie-blocked environments

class SafeStorage implements Storage {
  private memStore: Record<string, string> = {};
  private actualStorage: Storage | null = null;

  constructor(type: 'localStorage' | 'sessionStorage') {
    try {
      if (typeof window !== 'undefined' && window[type]) {
        // Test storage availability
        const testKey = '__storage_test_key__';
        window[type].setItem(testKey, testKey);
        window[type].removeItem(testKey);
        this.actualStorage = window[type];
      }
    } catch (e) {
      console.warn(`[SafeStorage] ${type} access is blocked or unavailable. Falling back to in-memory state.`, e);
    }
  }

  get length(): number {
    if (this.actualStorage) {
      try {
        return this.actualStorage.length;
      } catch (e) {
        return Object.keys(this.memStore).length;
      }
    }
    return Object.keys(this.memStore).length;
  }

  clear(): void {
    if (this.actualStorage) {
      try {
        this.actualStorage.clear();
        return;
      } catch (e) {}
    }
    this.memStore = {};
  }

  getItem(key: string): string | null {
    if (this.actualStorage) {
      try {
        return this.actualStorage.getItem(key);
      } catch (e) {
        return this.memStore[key] !== undefined ? this.memStore[key] : null;
      }
    }
    return this.memStore[key] !== undefined ? this.memStore[key] : null;
  }

  key(index: number): string | null {
    if (this.actualStorage) {
      try {
        return this.actualStorage.key(index);
      } catch (e) {
        return Object.keys(this.memStore)[index] || null;
      }
    }
    return Object.keys(this.memStore)[index] || null;
  }

  removeItem(key: string): void {
    if (this.actualStorage) {
      try {
        this.actualStorage.removeItem(key);
        return;
      } catch (e) {}
    }
    delete this.memStore[key];
  }

  setItem(key: string, value: string): void {
    if (this.actualStorage) {
      try {
        this.actualStorage.setItem(key, value);
        return;
      } catch (e) {
        this.memStore[key] = String(value);
      }
    } else {
      this.memStore[key] = String(value);
    }
  }
}

export const safeLocalStorage = new SafeStorage('localStorage');
export const safeSessionStorage = new SafeStorage('sessionStorage');
