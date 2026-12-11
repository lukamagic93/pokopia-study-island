/**
 * 存储适配器：封装微信小程序同步存储与 Node 内存存储，保证零依赖且深拷贝隔离。
 * @module core/storage/storageAdapter
 */

/**
 * 深拷贝可 JSON 序列化数据，模拟微信 Storage 边界行为。
 * @template T
 * @param {T} value
 * @returns {T}
 */
function safeClone(value) {
  if (value === undefined || value === null) {
    return value;
  }
  return JSON.parse(JSON.stringify(value));
}

/**
 * @typedef {Object} StorageAdapter
 * @property {<T>(key: string, fallback?: T) => T} get
 * @property {(key: string, value: any) => boolean} set
 * @property {(key: string) => boolean} remove
 * @property {() => Record<string, any>} [dump]
 */

/**
 * 创建用于 Node 单元测试与降级环境的内存存储适配器。
 * @param {Record<string, any>} [initialData]
 * @returns {StorageAdapter}
 */
function createMemoryStorageAdapter(initialData) {
  /** @type {Map<string, string>} */
  const store = new Map();
  if (initialData && typeof initialData === 'object') {
    Object.keys(initialData).forEach((key) => {
      if (initialData[key] !== undefined) {
        store.set(key, JSON.stringify(initialData[key]));
      }
    });
  }

  return {
    get(key, fallback = null) {
      if (!store.has(key)) {
        return fallback === undefined ? null : safeClone(fallback);
      }
      try {
        const raw = store.get(key);
        if (raw === undefined || raw === '') {
          return fallback === undefined ? null : safeClone(fallback);
        }
        return JSON.parse(raw);
      } catch (_err) {
        return fallback === undefined ? null : safeClone(fallback);
      }
    },

    set(key, value) {
      try {
        if (value === undefined) {
          store.delete(key);
          return true;
        }
        store.set(key, JSON.stringify(value));
        return true;
      } catch (_err) {
        return false;
      }
    },

    remove(key) {
      store.delete(key);
      return true;
    },

    dump() {
      /** @type {Record<string, any>} */
      const out = {};
      store.forEach((raw, key) => {
        try {
          out[key] = JSON.parse(raw);
        } catch (_err) {
          out[key] = raw;
        }
      });
      return out;
    },
  };
}

/**
 * 创建微信小程序 wx.*StorageSync 存储适配器（若不在微信环境则自动降级为内存存储）。
 * @returns {StorageAdapter}
 */
function createWxStorageAdapter() {
  const hasWx =
    typeof wx !== 'undefined' &&
    wx !== null &&
    typeof wx.getStorageSync === 'function' &&
    typeof wx.setStorageSync === 'function' &&
    typeof wx.removeStorageSync === 'function';

  if (!hasWx) {
    return createMemoryStorageAdapter();
  }

  return {
    get(key, fallback = null) {
      try {
        const value = wx.getStorageSync(key);
        if (value === '' || value === undefined || value === null) {
          return fallback === undefined ? null : safeClone(fallback);
        }
        return safeClone(value);
      } catch (_err) {
        return fallback === undefined ? null : safeClone(fallback);
      }
    },

    set(key, value) {
      try {
        wx.setStorageSync(key, safeClone(value));
        return true;
      } catch (_err) {
        return false;
      }
    },

    remove(key) {
      try {
        wx.removeStorageSync(key);
        return true;
      } catch (_err) {
        return false;
      }
    },
  };
}

/**
 * 创建浏览器 window.localStorage 存储适配器（供 HTML5 Web App 复用核心引擎；无 localStorage 时自动降级为内存存储）。
 * @param {string} [prefix] 可选键前缀
 * @returns {StorageAdapter}
 */
function createWebStorageAdapter(prefix = '') {
  const hasWebStorage =
    typeof window !== 'undefined' &&
    window !== null &&
    typeof window.localStorage !== 'undefined' &&
    window.localStorage !== null &&
    typeof window.localStorage.getItem === 'function' &&
    typeof window.localStorage.setItem === 'function' &&
    typeof window.localStorage.removeItem === 'function';

  if (!hasWebStorage) {
    return createMemoryStorageAdapter();
  }

  const keyOf = (key) => `${prefix}${key}`;

  return {
    get(key, fallback = null) {
      try {
        const raw = window.localStorage.getItem(keyOf(key));
        if (raw === null || raw === undefined || raw === '') {
          return fallback === undefined ? null : safeClone(fallback);
        }
        return JSON.parse(raw);
      } catch (_err) {
        return fallback === undefined ? null : safeClone(fallback);
      }
    },

    set(key, value) {
      try {
        if (value === undefined) {
          window.localStorage.removeItem(keyOf(key));
          return true;
        }
        window.localStorage.setItem(keyOf(key), JSON.stringify(value));
        return true;
      } catch (_err) {
        return false;
      }
    },

    remove(key) {
      try {
        window.localStorage.removeItem(keyOf(key));
        return true;
      } catch (_err) {
        return false;
      }
    },
  };
}

module.exports = {
  safeClone,
  createWxStorageAdapter,
  createWebStorageAdapter,
  createMemoryStorageAdapter,
};
