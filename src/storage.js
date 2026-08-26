import { supabase } from "./supabaseClient.js";

// Polyfills the window.storage.get/set API the app expects.
//
// Always writes/reads localStorage first for an instant, offline-safe
// response. When a Supabase project is configured (see supabaseClient.js)
// and the user is signed in, it also mirrors reads/writes to a per-user row
// in the `kv_store` table, so the same account sees the same data on any
// device. If a host environment already provides window.storage (e.g. an
// embedding platform), that implementation is left untouched.
if (typeof window !== "undefined" && !window.storage) {
  window.storage = {
    async get(key) {
      const localRaw = window.localStorage.getItem(key);

      if (!supabase) {
        return localRaw === null ? null : { value: localRaw };
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        return localRaw === null ? null : { value: localRaw };
      }

      try {
        const { data, error } = await supabase
          .from("kv_store")
          .select("value")
          .eq("user_id", user.id)
          .eq("key", key)
          .maybeSingle();
        if (error) throw error;
        if (data) {
          window.localStorage.setItem(key, data.value);
          return { value: data.value };
        }
      } catch {
        // Offline or request failed: fall back to whatever is cached locally.
      }

      return localRaw === null ? null : { value: localRaw };
    },

    async set(key, value) {
      window.localStorage.setItem(key, value);

      if (!supabase) return true;

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return true;

      try {
        const { error } = await supabase.from("kv_store").upsert({
          user_id: user.id,
          key,
          value,
          updated_at: new Date().toISOString(),
        });
        if (error) throw error;
      } catch {
        return false;
      }

      return true;
    },
  };
}
