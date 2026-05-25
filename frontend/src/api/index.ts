import axios from "axios";

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "/api/v1",
  timeout: 30000,
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      if (window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    }
    return Promise.reject(error);
  }
);

export default apiClient;

export async function login(email: string, password: string) {
  const { data } = await apiClient.post("/auth/login", {
    email,
    password,
    login_type: "password",
  });
  return data;
}

export async function loginByCode(email: string, code: string) {
  const { data } = await apiClient.post("/auth/login", {
    email,
    code,
    login_type: "code",
  });
  return data;
}

export async function register(email: string, password: string, code: string) {
  const { data } = await apiClient.post("/auth/register", { email, password, code });
  return data;
}

export async function sendCode(email: string, purpose = "register") {
  const { data } = await apiClient.post("/auth/send-code", { email, purpose });
  return data;
}

export async function getMe() {
  const { data } = await apiClient.get("/auth/me");
  return data;
}

export async function getConversations() {
  const { data } = await apiClient.get("/conversations");
  return data;
}

export async function getConversation(id: number) {
  const { data } = await apiClient.get(`/conversations/${id}`);
  return data;
}

export async function createConversation(title: string) {
  const { data } = await apiClient.post("/conversations", { title });
  return data;
}

export async function updateConversation(id: number, title: string) {
  const { data } = await apiClient.patch(`/conversations/${id}`, { title });
  return data;
}

export async function deleteConversation(id: number) {
  const { data } = await apiClient.delete(`/conversations/${id}`);
  return data;
}

export async function getKnowledgeBases() {
  const { data } = await apiClient.get("/kb");
  return data;
}

export async function createKnowledgeBase(formData: FormData) {
  const { data } = await apiClient.post("/kb", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

export async function deleteKnowledgeBase(id: number) {
  const { data } = await apiClient.delete(`/kb/${id}`);
  return data;
}

export async function updateProfile(data: { nickname?: string; avatar?: string }) {
  if (data.nickname !== undefined) {
    const res = await apiClient.patch("/profile/nickname", { nickname: data.nickname });
    return res.data;
  }
  if (data.avatar !== undefined) {
    const res = await apiClient.patch("/profile/avatar", { avatar: data.avatar });
    return res.data;
  }
}

export async function changePassword(code: string, newPassword: string) {
  const { data } = await apiClient.post("/profile/password", {
    code,
    new_password: newPassword,
  });
  return data;
}

export async function getProfile() {
  const { data } = await apiClient.get("/profile");
  return data;
}

export async function healthCheck() {
  const { data } = await apiClient.get("/health");
  return data;
}

export async function getTools() {
  const { data } = await apiClient.get("/tools");
  return data;
}

export async function textToImage(params: {
  prompt: string;
  negative_prompt?: string;
  size?: string;
  n?: number;
  prompt_extend?: boolean;
  watermark?: boolean;
  seed?: number;
}) {
  const { data } = await apiClient.post("/text-to-image", params);
  return data;
}

export async function imageEdit(params: {
  images: string[];
  prompt: string;
  negative_prompt?: string;
  size?: string;
  n?: number;
  prompt_extend?: boolean;
  watermark?: boolean;
  seed?: number;
}) {
  const { data } = await apiClient.post("/image-edit", params);
  return data;
}

export async function videoGeneration(params: {
  prompt?: string;
  negative_prompt?: string;
  media: { type: string; url: string }[];
  resolution?: string;
  duration?: number;
  prompt_extend?: boolean;
  watermark?: boolean;
  seed?: number;
}) {
  const { data } = await apiClient.post("/video-generation", params, {
    timeout: 900000,
  });
  return data;
}

export async function videoScriptChat(params: {
  message: string;
  video_type?: string;
  conversation_id?: string;
}) {
  const { data } = await apiClient.post("/video-script/chat", params);
  return data;
}

export async function videoScriptChatStream(
  params: {
    message: string;
    video_type?: string;
    conversation_id?: string;
  },
  onChunk: (chunk: string) => void,
  onDone: () => void,
  onError: (error: string) => void,
) {
  const token = localStorage.getItem("token");
  const resp = await fetch(`${import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"}/video-script/chat/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });

  if (!resp.ok) {
    const text = await resp.text();
    onError(text);
    return;
  }

  const reader = resp.body?.getReader();
  if (!reader) {
    onError("无法读取响应流");
    return;
  }

  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";
    for (const line of lines) {
      if (line.startsWith("data: ")) {
        const data = line.slice(6);
        if (data === "[DONE]") {
          onDone();
          return;
        }
        try {
          const parsed = JSON.parse(data);
          if (parsed.content) {
            onChunk(parsed.content);
          }
        } catch {
          // ignore parse errors
        }
      }
    }
  }
  onDone();
}

export async function textRewrite(params: { text: string }) {
  const { data } = await apiClient.post("/video-script/rewrite", params);
  return data;
}

export async function frameGeneration(params: {
  prompt: string;
  frame_type?: string;
  size?: string;
  n?: number;
  prompt_extend?: boolean;
  watermark?: boolean;
  seed?: number;
}) {
  const { data } = await apiClient.post("/frame-generation", params);
  return data;
}

export async function queryVideoTask(taskId: string) {
  const { data } = await apiClient.get(`/video-task/${taskId}`);
  return data;
}

export async function getBigDataConversations() {
  const { data } = await apiClient.get("/bigdata/conversations");
  return data;
}

export async function getBigDataConversation(id: number) {
  const { data } = await apiClient.get(`/bigdata/conversations/${id}`);
  return data;
}

export async function createBigDataConversation(title: string) {
  const { data } = await apiClient.post("/bigdata/conversations", { title });
  return data;
}

export async function updateBigDataConversation(id: number, title: string) {
  const { data } = await apiClient.patch(`/bigdata/conversations/${id}`, { title });
  return data;
}

export async function deleteBigDataConversation(id: number) {
  const { data } = await apiClient.delete(`/bigdata/conversations/${id}`);
  return data;
}
