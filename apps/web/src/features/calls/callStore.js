import { create } from 'zustand';
import { api } from '../../lib/api.js';

// Global paid-call state — one active call at a time. The SERVER owns money and
// the authoritative call state; this store only reflects it and fires the REST
// actions. Socket events (wired in CallCenter) drive the phase forward.
//
// phase: idle → (caller) outgoing → connecting → trial → consent → active → ended
//        idle → (callee) incoming → connecting → trial → consent → active → ended
//        any → error
const initial = {
  phase: 'idle',
  role: null, // 'caller' | 'callee'
  call: null, // the serialised Call object from the API
  peer: null, // { id, displayName, avatarUrl } of the other party
  runway: null, // { secondsUntilZero, billedSeconds } while PAID_ACTIVE
  endReason: null,
  errorMessage: null,
};

export const useCallStore = create((set, get) => ({
  ...initial,

  reset: () => set(initial),

  // ---- caller actions ----
  async startCall(peer, type = 'AUDIO') {
    if (get().phase !== 'idle') return; // already on a call
    set({ phase: 'outgoing', role: 'caller', peer, call: null, errorMessage: null });
    try {
      const { call } = await api.post('/calls', { calleeId: peer.id, type });
      set({ call });
      await api.post(`/calls/${call.id}/ring`);
    } catch (err) {
      set({ phase: 'error', errorMessage: err.message || 'Could not start the call.' });
    }
  },

  async connect() {
    const { call, role } = get();
    if (!call || role !== 'caller') return;
    try {
      await api.post(`/calls/${call.id}/connect`);
    } catch (err) {
      set({ phase: 'error', errorMessage: err.message || 'Could not connect the call.' });
    }
  },

  async expireTrial() {
    const { call, role } = get();
    if (!call || role !== 'caller') return;
    try {
      await api.post(`/calls/${call.id}/trial-expired`);
    } catch (err) {
      set({ phase: 'error', errorMessage: err.message || 'The call failed.' });
    }
  },

  async consent() {
    const { call } = get();
    if (!call) return;
    try {
      await api.post(`/calls/${call.id}/consent`);
    } catch (err) {
      set({ phase: 'error', errorMessage: err.message || 'Could not start paid time.' });
    }
  },

  // ---- callee actions ----
  receiveIncoming({ call, from }) {
    if (get().phase !== 'idle') return; // busy: ignore the second call for now
    set({ phase: 'incoming', role: 'callee', call, peer: from, errorMessage: null });
  },

  async accept() {
    const { call } = get();
    if (!call) return;
    try {
      await api.post(`/calls/${call.id}/accept`);
    } catch (err) {
      set({ phase: 'error', errorMessage: err.message || 'Could not accept the call.' });
    }
  },

  async reject() {
    const { call } = get();
    if (call) {
      try {
        await api.post(`/calls/${call.id}/reject`);
      } catch {
        // Best-effort: the server reconciles a stale ring on its own.
      }
    }
    get().reset();
  },

  // ---- either side ----
  async hangUp() {
    const { call } = get();
    if (call) {
      try {
        await api.post(`/calls/${call.id}/end`);
      } catch {
        // Best-effort: the call:ended event (or server timeout) will close it.
      }
    }
  },

  // ---- socket-driven transitions ----
  onAccepted() {
    if (get().role === 'caller') {
      set({ phase: 'connecting' });
      get().connect();
    }
  },
  onRejected: () => set({ phase: 'ended', endReason: 'REJECTED' }),
  onCancelled: () => get().reset(),
  onConnected: () => set({ phase: 'trial' }),
  onConsentRequired: () => set({ phase: 'consent' }),
  onPaidStarted: () => set({ phase: 'active', runway: null }),
  onBilling: (payload) => set({ runway: payload }),
  onEnded: (payload) =>
    set({ phase: 'ended', endReason: payload?.reason ?? get().endReason ?? 'ENDED' }),
}));
