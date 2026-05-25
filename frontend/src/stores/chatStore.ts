import { create } from "zustand";
import * as api from "../api";

interface Message {
  id?: number;
  conversation_id?: number;
  role: "user" | "assistant" | "tool";
  content: string;
  thinking?: string;
  images?: string[];
  tool_calls?: string;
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

interface ChatState {
  conversations: Conversation[];
  currentConvId: number | null;
  messages: Message[];
  isStreaming: boolean;
  webSearchEnabled: boolean;
  loading: boolean;
  toolEvents: ToolEvent[];
  fetchConversations: () => Promise<void>;
  createConversation: () => Promise<Conversation>;
  switchConversation: (id: number) => Promise<void>;
  deleteConversation: (id: number) => Promise<void>;
  sendMessage: (text: string, files?: File[], model?: string, kb?: string) => Promise<void>;
  startNewConversation: (id: number) => void;
  toggleWebSearch: () => void;
  clearToolEvents: () => void;
}

export const useChatStore = create<ChatState>((set, get) => ({
  conversations: [],
  currentConvId: null,
  messages: [],
  isStreaming: false,
  webSearchEnabled: true,
  loading: false,
  toolEvents: [],

  fetchConversations: async () => {
    try {
      const data = await api.getConversations();
      set({ conversations: data });
    } catch {
      set({ conversations: [] });
    }
  },

  createConversation: async () => {
    const conv = await api.createConversation("新对话");
    await get().fetchConversations();
    return conv;
  },

  switchConversation: async (id: number) => {
    set({ currentConvId: id, messages: [], toolEvents: [], loading: true });
    try {
      const data = await api.getConversation(id);
      const messages = (data.messages || []).map((m: any) => {
        let images: string[] | undefined;
        if (m.images && m.images !== "[]") {
          try {
            images = JSON.parse(m.images);
          } catch {
            images = undefined;
          }
        }
        return { ...m, images };
      });
      set({ messages, loading: false });
    } catch {
      set({ messages: [], loading: false });
    }
  },

  deleteConversation: async (id: number) => {
    await api.deleteConversation(id);
    const { currentConvId } = get();
    if (currentConvId === id) {
      set({ currentConvId: null, messages: [] });
    }
    await get().fetchConversations();
  },

  sendMessage: async (text: string, files?: File[], model?: string, kb?: string) => {
    const { currentConvId, webSearchEnabled } = get();
    if (!currentConvId) return;

    const images: string[] = [];
    if (files && files.length > 0) {
      for (const file of files) {
        if (file.type.startsWith("image/")) {
          const base64 = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.readAsDataURL(file);
          });
          images.push(base64);
        }
      }
    }

    const userMsg: Message = { role: "user", content: text, images: images.length > 0 ? images : undefined };
    set((s) => ({ messages: [...s.messages, userMsg], isStreaming: true }));

    const assistantMsg: Message = { role: "assistant", content: "" };
    set((s) => ({ messages: [...s.messages, assistantMsg], toolEvents: [] }));

    const token = localStorage.getItem("token");

    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL || "/api/v1"}/chat/stream`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            conversation_id: currentConvId,
            message: text,
            images,
            model,
            kb,
            web_search_enabled: webSearchEnabled,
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
            } else if (event.type === "kb_search") {
              set((s) => {
                if (event.status === "running") {
                  return {
                    toolEvents: [
                      ...s.toolEvents,
                      { name: event.name, input: event.input, status: "running" as const },
                    ],
                  };
                } else {
                  return {
                    toolEvents: s.toolEvents.map((te) =>
                      te.name === event.name && te.status === "running"
                        ? { ...te, output: event.output, status: "done" as const }
                        : te
                    ),
                  };
                }
              });
            } else if (event.type === "error") {
              set((s) => {
                const msgs = s.messages.map((msg, idx) => {
                  if (idx === s.messages.length - 1 && msg.role === "assistant") {
                    return { ...msg, content: `⚠️ ${event.content}` };
                  }
                  return msg;
                });
                return { messages: msgs };
              });
            } else if (event.type === "done") {
              const toolCallsJson = event.tool_calls || "[]";
              set((s) => {
                const msgs = s.messages.map((msg, idx) => {
                  if (idx === s.messages.length - 1 && msg.role === "assistant") {
                    return { ...msg, tool_calls: toolCallsJson };
                  }
                  return msg;
                });
                return { messages: msgs };
              });
            }
          } catch {
            // skip malformed lines
          }
        }
      }
    } catch (err: any) {
      set((s) => {
        const msgs = [...s.messages];
        const last = msgs[msgs.length - 1];
        if (last.role === "assistant") {
          last.content = `⚠️ 网络请求失败：${err.message}`;
        }
        return { messages: msgs };
      });
    } finally {
      set({ isStreaming: false });
    }
  },

  toggleWebSearch: () => {
    set((s) => ({ webSearchEnabled: !s.webSearchEnabled }));
  },

  clearToolEvents: () => {
    set({ toolEvents: [] });
  },

  startNewConversation: (id: number) => {
    set({ currentConvId: id, messages: [], toolEvents: [], loading: false });
  },
}));
