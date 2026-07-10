// Polyfills the window.storage.get/set API the app expects, backed by
// localStorage. If a host environment already provides window.storage
// (e.g. an embedding platform), that implementation is left untouched.
if (typeof window !== "undefined" && !window.storage) {
  window.storage = {
    async get(key) {
      const value = window.localStorage.getItem(key);
      return value === null ? null : { value };
    },
    async set(key, value) {
      window.localStorage.setItem(key, value);
      return true;
    },
  };
}
