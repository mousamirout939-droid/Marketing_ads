import axios from 'axios';
import { configureStore, createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

// Session transport: an httpOnly cookie is preferred, but browsers block
// third-party cookies when the app is embedded in a cross-origin preview iframe.
// The API returns the same JWT in the login/register response, so we keep a copy
// and send it as a Bearer header; the server accepts either.
export const TOKEN_KEY = 'orbit-token';
export const readToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
};
export const saveToken = (token) => {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
  } catch {
    /* storage unavailable (private mode); cookie still applies */
  }
};
export const clearToken = () => {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
};

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  headers: { 'x-orbit-client': 'web' },
});

http.interceptors.request.use((config) => {
  const token = readToken();
  if (token && !config.headers.Authorization) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const PUBLIC_PATHS = ['/', '/login', '/register'];

// Gateway/network hiccups happen when a preview host wakes up or restarts the
// server. Retry safe requests briefly before surfacing an error.
const GATEWAY_STATUS = new Set([502, 503, 504]);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

http.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config || {};
    const url = config.url || '';
    const status = error.response?.status;
    const method = (config.method || 'get').toLowerCase();
    const transient = !error.response || GATEWAY_STATUS.has(status);

    if (transient && ['get', 'head'].includes(method) && (config.__retries || 0) < 2) {
      config.__retries = (config.__retries || 0) + 1;
      await sleep(config.__retries === 1 ? 700 : 1800);
      return http(config);
    }

    const isSessionProbe = url.includes('/auth/me');
    const onPublicPage = PUBLIC_PATHS.includes(window.location.pathname);
    // A 401 on the session probe is normal for signed-out visitors; only react
    // when a protected view loses its session.
    if (status === 401 && !isSessionProbe) {
      clearToken();
      if (!onPublicPage) window.dispatchEvent(new Event('orbit:unauthorized'));
    }
    return Promise.reject(error);
  }
);

export const errorMessage = (error) => {
  const status = error?.response?.status;
  const serverMessage = error?.response?.data?.message;
  if (typeof serverMessage === 'string' && serverMessage) return serverMessage;
  if (GATEWAY_STATUS.has(status)) {
    return 'The Orbit server is waking up or restarting. Wait a few seconds and try again.';
  }
  if (error?.code === 'ERR_NETWORK' || (error?.request && !error?.response)) {
    return 'Cannot reach the Orbit server. Check your connection, then try again.';
  }
  if (error?.code === 'ECONNABORTED') return 'The request timed out. Please try again.';
  return 'Something went wrong. Please try again.';
};

export const errorFields = (error) => {
  const details = error?.response?.data?.details || [];
  return Object.fromEntries(details.map((d) => [d.field, d.message]));
};

/* ------------------------------------------------------------------ */
/* Redux                                                               */
/* ------------------------------------------------------------------ */

export const fetchMe = createAsyncThunk('auth/me', async () => {
  const { data } = await http.get('/auth/me');
  return data.user;
});

const authFailure = (error) => ({ message: errorMessage(error), fields: errorFields(error) });

export const loginUser = createAsyncThunk('auth/login', async (payload, { rejectWithValue }) => {
  try {
    const { data } = await http.post('/auth/login', payload);
    saveToken(data.token);
    return data.user;
  } catch (error) {
    return rejectWithValue(authFailure(error));
  }
});

export const registerUser = createAsyncThunk('auth/register', async (payload, { rejectWithValue }) => {
  try {
    const { data } = await http.post('/auth/register', payload);
    saveToken(data.token);
    return data.user;
  } catch (error) {
    return rejectWithValue(authFailure(error));
  }
});

export const logoutUser = createAsyncThunk('auth/logout', async () => {
  try {
    await http.post('/auth/logout');
  } catch {
    /* the local session is cleared regardless */
  }
  clearToken();
});

const authSlice = createSlice({
  name: 'auth',
  // `initialized` turns true once the first session check settles and only then
  // gates the route guards. `status` tracks in-flight auth requests and must not
  // unmount the sign-in form (that used to wipe the error message on failure).
  initialState: { user: null, status: 'idle', initialized: false, error: null },
  reducers: {
    setUser(state, action) {
      state.user = action.payload;
      state.status = 'ready';
      state.initialized = true;
    },
    logout(state) {
      state.user = null;
      state.status = 'ready';
      state.initialized = true;
      clearToken();
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchMe.pending, (state) => {
        state.status = 'loading';
      })
      .addCase(fetchMe.fulfilled, (state, action) => {
        state.user = action.payload;
        state.status = 'ready';
        state.initialized = true;
      })
      .addCase(fetchMe.rejected, (state) => {
        state.user = null;
        state.status = 'ready';
        state.initialized = true;
      })
      .addCase(loginUser.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.user = action.payload;
        state.status = 'ready';
        state.initialized = true;
      })
      .addCase(loginUser.rejected, (state, action) => {
        // Must return to 'ready': 'idle' means "still booting" and would leave
        // the route guard stuck on the loading screen after a failed sign-in.
        state.status = 'ready';
        state.error = action.payload;
      })
      .addCase(registerUser.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(registerUser.fulfilled, (state, action) => {
        state.user = action.payload;
        state.status = 'ready';
        state.initialized = true;
      })
      .addCase(registerUser.rejected, (state, action) => {
        state.status = 'ready';
        state.error = action.payload;
      })
      .addCase(logoutUser.fulfilled, (state) => {
        state.user = null;
        state.status = 'ready';
        state.initialized = true;
      });
  },
});

const uiSlice = createSlice({
  name: 'ui',
  initialState: {
    theme: localStorage.getItem('orbit-theme') || 'light',
    sidebarOpen: false,
  },
  reducers: {
    setTheme(state, action) {
      state.theme = action.payload;
      localStorage.setItem('orbit-theme', action.payload);
      document.documentElement.classList.toggle('dark', action.payload === 'dark');
    },
    toggleSidebar(state) {
      state.sidebarOpen = !state.sidebarOpen;
    },
    closeSidebar(state) {
      state.sidebarOpen = false;
    },
  },
});

export const { setUser, logout } = authSlice.actions;
export const { setTheme, toggleSidebar, closeSidebar } = uiSlice.actions;

export const store = configureStore({
  reducer: { auth: authSlice.reducer, ui: uiSlice.reducer },
});

export const useAuth = () => useSelector((state) => state.auth);
export const useUI = () => useSelector((state) => state.ui);
export const useAppDispatch = () => useDispatch();

/* ------------------------------------------------------------------ */
/* Data hooks                                                          */
/* ------------------------------------------------------------------ */

export function useFetch(path, { deps = [], enabled = true } = {}) {
  const [state, setState] = useState({ data: null, loading: Boolean(enabled), error: null });
  const firstLoad = useRef(true);

  const load = useCallback(async () => {
    if (!enabled) return;
    setState((prev) => ({ ...prev, loading: firstLoad.current || !prev.data, error: null }));
    try {
      const { data } = await http.get(path);
      setState({ data, loading: false, error: null });
    } catch (error) {
      setState({ data: null, loading: false, error: errorMessage(error) });
    } finally {
      firstLoad.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, enabled, ...deps]);

  useEffect(() => {
    load();
  }, [load]);

  return { ...state, refresh: load, setData: (data) => setState((s) => ({ ...s, data })) };
}

/* ------------------------------------------------------------------ */
/* Formatting                                                          */
/* ------------------------------------------------------------------ */

export const money = (value, digits = 0) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(Number(value) || 0);

export const compact = (value) =>
  new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(value) || 0);

export const num = (value) => new Intl.NumberFormat('en-US').format(Number(value) || 0);

export const pct = (value, digits = 1) => `${Number(value || 0).toFixed(digits)}%`;

export const dateShort = (value) =>
  value ? new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—';

export const dateLong = (value) =>
  value ? new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';

export const dateInput = (value) => (value ? new Date(value).toISOString().slice(0, 10) : '');

export const timeAgo = (value) => {
  if (!value) return '';
  const seconds = Math.floor((Date.now() - new Date(value)) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return dateShort(value);
};

export const initials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

export const CHANNEL_META = {
  google: { label: 'Google', color: '#4285F4' },
  facebook: { label: 'Facebook', color: '#1877F2' },
  instagram: { label: 'Instagram', color: '#E1306C' },
  linkedin: { label: 'LinkedIn', color: '#0A66C2' },
  youtube: { label: 'YouTube', color: '#FF0033' },
  email: { label: 'Email', color: '#7C5CFC' },
};

export const STATUS_TONE = {
  active: 'mint',
  paused: 'amber',
  draft: 'slate',
  completed: 'iris',
  new: 'iris',
  contacted: 'blue',
  qualified: 'teal',
  proposal: 'amber',
  negotiation: 'orange',
  won: 'mint',
  lost: 'rose',
};
