import { create } from "zustand";
import * as api from "../api";

interface Message {
  id?: number;
  conversation_id?: number;
  role: "user" | "assistant";
  content: string;
  thinking?: string;
  created_at?: string;
}

interface ToolEvent {
  name: string;
  input: string;
  output?: string;
  status: "running" | "done";
}

interface Conversation {
  id: number;
  title: string;
  thread_id: string;
  created_at: string;
  updated_at: string;
}

interface BigDataState {
  conversations: Conversation[];
  currentConvId: number | null;
  messages: Message[];
  isStreaming: boolean;
  loading: boolean;
  toolEvents: ToolEvent[];
  fetchConversations: () => Promise<void>;
  createConversation: () => Promise<Conversation>;
  switchConversation: (id: number) => Promise<void>;
  deleteConversation: (id: number) => Promise<void>;
  sendMessage: (text: string) => Promise<void>;
  clearToolEvents: () => void;
}

export const useBigDataStore = create<BigDataState>((set, get) => ({
  conversations: [],
  currentConvId: null,
  messages: [],
  isStreaming: false,
  loading: false,
  toolEvents: [],

  fetchConversations: async () => {
    try {
      const data = await api.getBigDataConversations();
      set({ conversations: data });
    } catch {
      set({ conversations: [] });
    }
  },

  createConversation: async () => {
    const conv = await api.createBigDataConversation("大数据对话");
    await get().fetchConversations();
    return conv;
  },

  switchConversation: async (id: number) => {
    set({ currentConvId: id, messages: [], toolEvents: [], loading: true });
    try {
      const data = await api.getBigDataConversation(id);
      const messages = (data.messages || []).map((m: any) => ({ ...m }));
      set({ messages, loading: false });
    } catch {
      set({ messages: [], loading: false });
    }
  },

  deleteConversation: async (id: number) => {
    await api.deleteBigDataConversation(id);
    const { currentConvId } = get();
    if (currentConvId === id) {
      set({ currentConvId: null, messages: [] });
    }
    await get().fetchConversations();
  },

  sendMessage: async (text: string) => {
    const { currentConvId } = get();
    if (!currentConvId) return;

    const userMsg: Message = { role: "user", content: text };
    set((s) => ({ messages: [...s.messages, userMsg], isStreaming: true }));

    const assistantMsg: Message = { role: "assistant", content: "" };
    set((s) => ({ messages: [...s.messages, assistantMsg], toolEvents: [] }));

    const token = localStorage.getItem("token");

    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL || "/api/v1"}/bigdata/chat/stream`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            conversation_id: String(currentConvId),
            message: text,
          }),
        }
      );

      const reader = response.body?.getReader();
      if (!reader) return;

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const jsonStr = line.slice(6);

          try {
            const event = JSON.parse(jsonStr);

            if (event.type === "token") {
              set((s) => {
                const msgs = s.messages.map((msg, idx) => {
                  if (idx === s.messages.length - 1 && msg.role === "assistant") {
                    return { ...msg, content: msg.content + event.content };
                  }
                  return msg;
                });
                return { messages: msgs };
              });
            } else if (event.type === "thinking") {
              set((s) => {
                const msgs = s.messages.map((msg, idx) => {
                  if (idx === s.messages.length - 1 && msg.role === "assistant") {
                    return { ...msg, thinking: (msg.thinking || "") + event.content };
                  }
                  return msg;
                });
                return { messages: msgs };
              });
            } else if (event.type === "tool_start") {
              set((s) => ({
                toolEvents: [
                  ...s.toolEvents,
                  { name: event.name, input: event.input, status: "running" as const },
                ],
              }));
            } else if (event.type === "tool_end") {
              set((s) => ({
                toolEvents: s.toolEvents.map((te) =>
                  te.name === event.name && te.status === "running"
                    ? { ...te, output: event.output, status: "done" as const }
                    : te
                ),
              }));
            } else if (event.type === "error") {
              set((s) => {
                const msgs = s.messages.map((msg, idx) => {
                  if (idx === s.messages.length - 1 && msg.role === "assistant") {
                    return { ...msg, content: msg.content + `\n\n⚠️ ${event.content}` };
                  }
                  return msg;
                });
                return { messages: msgs };
              });
            } else if (event.type === "done") {
              // no-op
            }
          } catch {
            // ignore parse errors
          }
        }
      }
    } catch {
      set((s) => {
        const msgs = s.messages.map((msg, idx) => {
          if (idx === s.messages.length - 1 && msg.role === "assistant") {
            return { ...msg, content: msg.content + "\n\n⚠️ 网络连接失败，请重试。" };
          }
          return msg;
        });
        return { messages: msgs };
      });
    } finally {
      set({ isStreaming: false });
    }
  },

  clearToolEvents: () => set({ toolEvents: [] }),
}));
