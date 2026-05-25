import { create } from "zustand";
import * as api from "../api";

interface User {
  id: number;
  email: string;
  nickname: string;
  avatar: string;
}

interface AuthState {
  token: string | null;
  user: User | null;
  isLoggedIn: boolean;
  loading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  loginByCode: (email: string, code: string) => Promise<void>;
  register: (email: string, password: string, code: string) => Promise<void>;
  logout: () => void;
  checkAuth: () => Promise<void>;
  clearError: () => void;
  updateUser: (user: User) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  token: localStorage.getItem("token"),
  user: JSON.parse(localStorage.getItem("user") || "null"),
  isLoggedIn: !!localStorage.getItem("token"),
  loading: false,
  error: null,

  login: async (email: string, password: string) => {
    set({ loading: true, error: null });
    try {
      const data = await api.login(email, password);
      localStorage.setItem("token", data.access_token);
      localStorage.setItem("user", JSON.stringify(data.user));
      set({ token: data.access_token, user: data.user, isLoggedIn: true, loading: false });
    } catch (err: any) {
      const msg = err.response?.data?.detail || "登录失败";
      set({ error: msg, loading: false });
      throw new Error(msg);
    }
  },

  loginByCode: async (email: string, code: string) => {
    set({ loading: true, error: null });
    try {
      const data = await api.loginByCode(email, code);
      localStorage.setItem("token", data.access_token);
      localStorage.setItem("user", JSON.stringify(data.user));
      set({ token: data.access_token, user: data.user, isLoggedIn: true, loading: false });
    } catch (err: any) {
      const msg = err.response?.data?.detail || "登录失败";
      set({ error: msg, loading: false });
      throw new Error(msg);
    }
  },

  register: async (email: string, password: string, code: string) => {
    set({ loading: true, error: null });
    try {
      const data = await api.register(email, password, code);
      localStorage.setItem("token", data.access_token);
      localStorage.setItem("user", JSON.stringify(data.user));
      set({ token: data.access_token, user: data.user, isLoggedIn: true, loading: false });
    } catch (err: any) {
      const msg = err.response?.data?.detail || "注册失败";
      set({ error: msg, loading: false });
      throw new Error(msg);
    }
  },

  logout: () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    set({ token: null, user: null, isLoggedIn: false });
  },

  checkAuth: async () => {
    const token = localStorage.getItem("token");
    if (!token) {
      set({ isLoggedIn: false, user: null });
      return;
    }
    try {
      const user = await api.getMe();
      localStorage.setItem("user", JSON.stringify(user));
      set({ user, isLoggedIn: true });
    } catch {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      set({ token: null, user: null, isLoggedIn: false });
    }
  },

  clearError: () => set({ error: null }),

  updateUser: (user: User) => {
    localStorage.setItem("user", JSON.stringify(user));
    set({ user });
  },
}));
