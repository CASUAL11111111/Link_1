import { useEffect, useState, useRef, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Layout,
  Input,
  Button,
  message,
  Typography,
  Switch,
  Spin,
  Popconfirm,
  Upload,
  Dropdown,
  Avatar,
  Divider,
} from "antd";
import {
  PlusOutlined,
  DeleteOutlined,
  EditOutlined,
  SendOutlined,
  GlobalOutlined,
  PictureOutlined,
  AudioOutlined,
  LogoutOutlined,
  UserOutlined,
  BookOutlined,
  LoadingOutlined,
  MenuOutlined,
  DownOutlined,
  PaperClipOutlined,
  MoreOutlined,
  DatabaseOutlined,
  VideoCameraOutlined,
  CloudServerOutlined,
} from "@ant-design/icons";
import { useAuthStore } from "../stores/authStore";
import { useChatStore } from "../stores/chatStore";
import { getKnowledgeBases, getTools, updateConversation } from "../api";
import ChatBubble from "../components/ChatBubble";
import ToolCallPanel from "../components/ToolCallPanel";
import dayjs from "dayjs";

const { Sider, Content } = Layout;
const { TextArea } = Input;
const { Text, Title } = Typography;

interface ToolEvent {
  name: string;
  input: string;
  output?: string;
  status: "running" | "done";
}

type DisplayItem =
  | { kind: "message"; role: "user" | "assistant"; content: string; thinking?: string; images?: string[]; isStreaming?: boolean }
  | { kind: "tool"; name: string; input: string; output?: string; status: "running" | "done" };

const CLAUDE_COLORS = {
  sidebarBg: "#f9f9f9",
  sidebarBorder: "#e5e5e5",
  mainBg: "#ffffff",
  messageBg: "#f5f5f5",
  userBubbleBg: "#f0f0f0",
  assistantBubbleBg: "#ffffff",
  textPrimary: "#1a1a1a",
  textSecondary: "#6b6b6b",
  accentColor: "#6b4eff",
  accentHover: "#5a3de6",
  inputBorder: "#e0e0e0",
  inputBg: "#ffffff",
  hoverBg: "#ececec",
  activeBg: "#e8e4f8",
};

function ChatPage() {
  const navigate = useNavigate();
  const { user, isLoggedIn, logout, checkAuth, loading: authLoading } = useAuthStore();
  const {
    conversations,
    currentConvId,
    messages,
    isStreaming,
    webSearchEnabled,
    loading,
    toolEvents,
    fetchConversations,
    createConversation,
    switchConversation,
    deleteConversation,
    sendMessage,
    toggleWebSearch,
    startNewConversation,
  } = useChatStore();

  const [inputValue, setInputValue] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [showAttachmentMenu, setShowAttachmentMenu] = useState(false);
  const [showModelMenu, setShowModelMenu] = useState(false);
  const [selectedModel, setSelectedModel] = useState("qwen3.7-max");
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [recognition, setRecognition] = useState<any>(null);
  const [knowledgeBases, setKnowledgeBases] = useState<any[]>([]);
  const [selectedKb, setSelectedKb] = useState<string>("");
  const [builtinTools, setBuiltinTools] = useState<any[]>([]);
  const [searchTools, setSearchTools] = useState<any[]>([]);
  const [mcpServers, setMcpServers] = useState<any[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<any>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && "webkitSpeechRecognition" in window || "SpeechRecognition" in window) {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      const recognitionInstance = new SpeechRecognition();
      recognitionInstance.continuous = true;
      recognitionInstance.interimResults = true;
      recognitionInstance.lang = "zh-CN";

      recognitionInstance.onresult = (event: any) => {
        let transcript = "";
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        setInputValue((prev) => prev + transcript);
      };

      recognitionInstance.onerror = (event: any) => {
        console.error("语音识别错误:", event.error);
        setIsRecording(false);
      };

      recognitionInstance.onend = () => {
        setIsRecording(false);
      };

      setRecognition(recognitionInstance);
    }
  }, []);

  useEffect(() => {
    if (isLoggedIn) {
      fetchKnowledgeBases();
    }
  }, [isLoggedIn]);

  const fetchKnowledgeBases = async () => {
    try {
      const kbs = await getKnowledgeBases();
      setKnowledgeBases(kbs || []);
    } catch {
      setKnowledgeBases([]);
    }
  };

  useEffect(() => {
    checkAuth();
  }, []);

  const loadTools = useCallback(async () => {
    try {
      const res = await getTools();
      console.log("Tools API response:", res);
      setBuiltinTools(res.builtin_tools || []);
      setSearchTools(res.search_tools || []);
      setMcpServers(res.mcp_servers || []);
    } catch (e) {
      console.error("Failed to load tools:", e);
      setBuiltinTools([]);
      setSearchTools([]);
      setMcpServers([]);
    }
  }, []);

  useEffect(() => {
    if (isLoggedIn) {
      fetchConversations();
      fetchKnowledgeBases();
      loadTools();
    }
  }, [isLoggedIn, loadTools]);

  useEffect(() => {
    if (isLoggedIn === false && !authLoading) {
      navigate("/login");
    }
  }, [isLoggedIn, authLoading]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleNewConv = async () => {
    try {
      const conv = await createConversation();
      switchConversation(conv.id);
    } catch {
      message.error("创建对话失败");
    }
  };

  const handleSend = async () => {
    const text = inputValue.trim();
    if ((!text && uploadedFiles.length === 0) || isStreaming) return;

    let convId = currentConvId;
    if (!convId) {
      const conv = await createConversation();
      convId = conv.id;
      startNewConversation(conv.id);
    }

    const files = [...uploadedFiles];
    const model = selectedModel;
    const kb = selectedKb;
    setInputValue("");
    setUploadedFiles([]);
    await sendMessage(text, files, model, kb);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleEditTitle = async (id: number) => {
    if (editTitle.trim()) {
      await updateConversation(id, editTitle.trim());
      await fetchConversations();
    }
    setEditingId(null);
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const handleFileUpload = (file: File) => {
    setUploadedFiles((prev) => [...prev, file]);
    message.success(`已上传: ${file.name}`);
    return false;
  };

  const removeFile = (index: number) => {
    setUploadedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const toggleRecording = () => {
    if (!recognition) {
      message.error("您的浏览器不支持语音识别");
      return;
    }

    if (isRecording) {
      recognition.stop();
      setIsRecording(false);
    } else {
      recognition.start();
      setIsRecording(true);
    }
  };

  if (authLoading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100vh", background: CLAUDE_COLORS.mainBg }}>
        <Spin size="large" />
      </div>
    );
  }

  const displayItems: DisplayItem[] = useMemo(() => {
    const items: DisplayItem[] = [];
    const msgs = messages;
    const tools = toolEvents;

    for (let i = 0; i < msgs.length; i++) {
      const msg = msgs[i];

      if (msg.role === "user") {
        items.push({ kind: "message", role: "user", content: msg.content, images: msg.images });
      }

      if (msg.role === "assistant") {
        const isLast = i === msgs.length - 1;
        const isStreamingAi = isLast && isStreaming;

        if (isStreamingAi && tools.length > 0) {
          for (const te of tools) {
            items.push({ kind: "tool", ...te });
          }
        } else if (msg.tool_calls && msg.tool_calls !== "[]") {
          try {
            const parsed: ToolEvent[] = JSON.parse(msg.tool_calls);
            for (const te of parsed) {
              items.push({ kind: "tool", ...te, status: "done" });
            }
          } catch {}
        }

        items.push({ kind: "message", role: "assistant", content: msg.content, thinking: msg.thinking, isStreaming: isStreamingAi });
      }
    }

    return items;
  }, [messages, toolEvents, isStreaming]);

  const groupedConvs = conversations.reduce(
    (acc, conv) => {
      const date = dayjs(conv.created_at).format("YYYY-MM-DD");
      if (!acc[date]) acc[date] = [];
      acc[date].push(conv);
      return acc;
    },
    {} as Record<string, typeof conversations>
  );

  const sortedDates = Object.keys(groupedConvs).sort((a, b) => b.localeCompare(a));

  const modelOptions = [
    { key: "qwen3.7-max", label: "Qwen 3.7 Max", desc: "默认模型", supportsImages: true },
    { key: "qwen3.6-plus", label: "Qwen 3.6 Plus", desc: "快速响应", supportsImages: true },
    { key: "kimi-k2.6", label: "Kimi K2.6", desc: "长上下文", supportsImages: true },
    { key: "deepseek-v4-pro", label: "DeepSeek V4 Pro", desc: "不支持图片", supportsImages: false },
  ];

  const selectedModelInfo = modelOptions.find((m) => m.key === selectedModel) || modelOptions[0];

  return (
    <Layout style={{ height: "100vh", background: CLAUDE_COLORS.mainBg }}>
      <Sider
        width={260}
        collapsedWidth={0}
        collapsible
        collapsed={collapsed}
        trigger={null}
        style={{
          background: CLAUDE_COLORS.sidebarBg,
          borderRight: `1px solid ${CLAUDE_COLORS.sidebarBorder}`,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", height: "100%", padding: "8px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 12px", marginBottom: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Button
                type="text"
                size="small"
                icon={<MenuOutlined style={{ fontSize: 14 }} />}
                onClick={() => setCollapsed(!collapsed)}
                style={{ padding: 4 }}
              />
              <Title level={5} style={{ margin: 0, fontSize: 16, fontWeight: 600, color: CLAUDE_COLORS.textPrimary }}>
                Link
              </Title>
            </div>
          </div>

          <Button
            type="text"
            icon={<PlusOutlined />}
            onClick={handleNewConv}
            style={{
              width: "100%",
              justifyContent: "flex-start",
              padding: "8px 12px",
              fontSize: 14,
              color: CLAUDE_COLORS.textPrimary,
              borderRadius: 6,
              marginBottom: 4,
              fontWeight: 500,
            }}
          >
            New chat
          </Button>

          <Button
            type="text"
            icon={<PictureOutlined />}
            onClick={() => navigate("/image-gen")}
            style={{
              width: "100%",
              justifyContent: "flex-start",
              padding: "8px 12px",
              fontSize: 14,
              color: CLAUDE_COLORS.textPrimary,
              borderRadius: 6,
              marginBottom: 4,
              fontWeight: 500,
            }}
          >
            图像生成
          </Button>

          <Button
            type="text"
            icon={<VideoCameraOutlined />}
            onClick={() => navigate("/video-gen")}
            style={{
              width: "100%",
              justifyContent: "flex-start",
              padding: "8px 12px",
              fontSize: 14,
              color: CLAUDE_COLORS.textPrimary,
              borderRadius: 6,
              marginBottom: 4,
              fontWeight: 500,
            }}
          >
            视频生成
          </Button>

          <Button
            type="text"
            icon={<CloudServerOutlined />}
            onClick={() => navigate("/bigdata")}
            style={{
              width: "100%",
              justifyContent: "flex-start",
              padding: "8px 12px",
              fontSize: 14,
              color: CLAUDE_COLORS.textPrimary,
              borderRadius: 6,
              marginBottom: 8,
              fontWeight: 500,
            }}
          >
            大数据智能体
          </Button>

          <Divider style={{ margin: "8px 0" }} />

          <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", minHeight: 0 }}>
            <div style={{ flex: 1, overflow: "auto", padding: "0 4px" }}>
              <div style={{ padding: "4px 12px", marginBottom: 4 }}>
                <Text style={{ fontSize: 11, fontWeight: 500, color: CLAUDE_COLORS.textSecondary, textTransform: "uppercase" }}>
                  Recents
                </Text>
              </div>

              {sortedDates.map((date) => (
                <div key={date}>
                  <Text style={{ fontSize: 11, color: CLAUDE_COLORS.textSecondary, padding: "4px 12px", display: "block" }}>
                    {dayjs(date).format("M月D日")}
                  </Text>
                  {groupedConvs[date].map((conv) => (
                    <div
                      key={conv.id}
                      onClick={() => { switchConversation(conv.id); }}
                      style={{
                        padding: "6px 12px",
                        margin: "1px 0",
                        borderRadius: 6,
                        cursor: "pointer",
                        background: conv.id === currentConvId ? CLAUDE_COLORS.activeBg : "transparent",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        transition: "background 0.15s",
                      }}
                      onMouseEnter={(e) => {
                        if (conv.id !== currentConvId) {
                          (e.currentTarget as HTMLElement).style.background = CLAUDE_COLORS.hoverBg;
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (conv.id !== currentConvId) {
                          (e.currentTarget as HTMLElement).style.background = "transparent";
                        }
                      }}
                    >
                      {editingId === conv.id ? (
                        <Input
                          size="small"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          onPressEnter={() => handleEditTitle(conv.id)}
                          onBlur={() => handleEditTitle(conv.id)}
                          autoFocus
                          onClick={(e) => e.stopPropagation()}
                          style={{ fontSize: 13 }}
                        />
                      ) : (
                        <Text
                          ellipsis
                          style={{ flex: 1, fontSize: 13, color: CLAUDE_COLORS.textPrimary }}
                        >
                          {conv.title}
                        </Text>
                      )}
                      <div style={{ display: "flex", gap: 2, opacity: conv.id === currentConvId ? 1 : 0, transition: "opacity 0.15s" }}>
                        <Button
                          type="text"
                          size="small"
                          icon={<EditOutlined style={{ fontSize: 12 }} />}
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingId(conv.id);
                            setEditTitle(conv.title);
                          }}
                          style={{ padding: 2, height: 24, minWidth: 24 }}
                        />
                        <Popconfirm
                          title="确定删除此对话？"
                          onConfirm={async (e) => {
                            e?.stopPropagation();
                            await deleteConversation(conv.id);
                          }}
                          onCancel={(e) => e?.stopPropagation()}
                        >
                          <Button
                            type="text"
                            size="small"
                            danger
                            icon={<DeleteOutlined style={{ fontSize: 12 }} />}
                            onClick={(e) => e.stopPropagation()}
                            style={{ padding: 2, height: 24, minWidth: 24 }}
                          />
                        </Popconfirm>
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>

            <Divider style={{ margin: "8px 0" }} />

            <div style={{ flex: 1, overflow: "auto", padding: "0 4px" }}>
              <div style={{ padding: "4px 12px", marginBottom: 4 }}>
                <Text style={{ fontSize: 11, fontWeight: 500, color: CLAUDE_COLORS.textSecondary, textTransform: "uppercase" }}>
                  Tools & MCP
                </Text>
              </div>

              {builtinTools.length > 0 && (
                <div style={{ marginBottom: 8 }}>
                  <Text style={{ fontSize: 11, color: CLAUDE_COLORS.textSecondary, padding: "2px 12px", display: "block" }}>
                    内置工具
                  </Text>
                  {builtinTools.map((tool) => (
                    <div
                      key={tool.name}
                      style={{
                        padding: "4px 12px",
                        margin: "1px 0",
                        borderRadius: 4,
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <div style={{
                        width: 6, height: 6, borderRadius: "50%",
                        background: CLAUDE_COLORS.accentColor, flexShrink: 0,
                      }} />
                      <Text style={{ fontSize: 12, color: CLAUDE_COLORS.textPrimary }} ellipsis>
                        {tool.name}
                      </Text>
                    </div>
                  ))}
                </div>
              )}

              {searchTools.length > 0 && (
                <div style={{ marginBottom: 8 }}>
                  <Text style={{ fontSize: 11, color: CLAUDE_COLORS.textSecondary, padding: "2px 12px", display: "block" }}>
                    搜索工具
                  </Text>
                  {searchTools.map((tool) => (
                    <div
                      key={tool.name}
                      style={{
                        padding: "4px 12px",
                        margin: "1px 0",
                        borderRadius: 4,
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <div style={{
                        width: 6, height: 6, borderRadius: "50%",
                        background: "#52c41a", flexShrink: 0,
                      }} />
                      <Text style={{ fontSize: 12, color: CLAUDE_COLORS.textPrimary }} ellipsis>
                        {tool.name}
                      </Text>
                    </div>
                  ))}
                </div>
              )}

              {mcpServers.length > 0 && (
                <div style={{ marginBottom: 8 }}>
                  <Text style={{ fontSize: 11, color: CLAUDE_COLORS.textSecondary, padding: "2px 12px", display: "block" }}>
                    MCP 服务
                  </Text>
                  {mcpServers.map((server) => (
                    <div
                      key={server.name}
                      style={{
                        padding: "4px 12px",
                        margin: "1px 0",
                        borderRadius: 4,
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <div style={{
                        width: 6, height: 6, borderRadius: "50%",
                        background: server.status === "configured" ? "#52c41a" : "#d9d9d9", flexShrink: 0,
                      }} />
                      <Text style={{ fontSize: 12, color: CLAUDE_COLORS.textPrimary }} ellipsis>
                        {server.name}
                      </Text>
                      <Text style={{ fontSize: 10, color: CLAUDE_COLORS.textSecondary, flexShrink: 0 }}>
                        {server.status === "configured" ? "已配置" : "未配置"}
                      </Text>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div style={{ borderTop: `1px solid ${CLAUDE_COLORS.sidebarBorder}`, paddingTop: 8, marginTop: 8, padding: "8px 4px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 8px", marginBottom: 4 }}>
              <Avatar size={28} style={{ background: CLAUDE_COLORS.accentColor, fontSize: 12 }}>
                {user?.nickname?.charAt(0) || "U"}
              </Avatar>
              <div style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 13, fontWeight: 500, color: CLAUDE_COLORS.textPrimary, display: "block" }}>
                  {user?.nickname || "User"}
                </Text>
                <Text style={{ fontSize: 11, color: CLAUDE_COLORS.textSecondary }}>
                  Free plan
                </Text>
              </div>
              <Button
                type="text"
                size="small"
                icon={<MoreOutlined style={{ fontSize: 14 }} />}
                style={{ padding: 4 }}
              />
            </div>

            <div style={{ display: "flex", gap: 4 }}>
              <Button
                type="text"
                size="small"
                icon={<UserOutlined style={{ fontSize: 14 }} />}
                onClick={() => navigate("/profile")}
                style={{ flex: 1, justifyContent: "flex-start", fontSize: 13 }}
              >
                个人中心
              </Button>
              <Button
                type="text"
                size="small"
                icon={<BookOutlined style={{ fontSize: 14 }} />}
                onClick={() => navigate("/kb")}
                style={{ flex: 1, justifyContent: "flex-start", fontSize: 13 }}
              >
                知识库
              </Button>
            </div>

            <Button
              type="text"
              size="small"
              danger
              icon={<LogoutOutlined style={{ fontSize: 14 }} />}
              onClick={handleLogout}
              style={{ width: "100%", justifyContent: "flex-start", fontSize: 13, marginTop: 4 }}
            >
              退出登录
            </Button>
          </div>
        </div>
      </Sider>

      <Layout style={{ background: CLAUDE_COLORS.mainBg }}>
        {collapsed && (
          <Button
            type="text"
            icon={<MenuOutlined style={{ fontSize: 16 }} />}
            onClick={() => setCollapsed(false)}
            style={{
              position: "absolute",
              top: 12,
              left: 12,
              zIndex: 100,
              padding: 8,
              background: CLAUDE_COLORS.sidebarBg,
              borderRadius: 6,
              border: `1px solid ${CLAUDE_COLORS.sidebarBorder}`,
            }}
          />
        )}
        <Content style={{ display: "flex", flexDirection: "column", height: "100vh" }}>
          <div
            style={{
              flex: 1,
              overflow: "auto",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
            }}
          >
            {!currentConvId && !loading ? (
              <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", height: "100%", maxWidth: 768, width: "100%", padding: "0 24px" }}>
                <div style={{ textAlign: "center", marginBottom: 32 }}>
                  <Title level={2} style={{ color: CLAUDE_COLORS.textPrimary, fontWeight: 500, marginBottom: 8 }}>
                    Link
                  </Title>
                  <Text style={{ fontSize: 16, color: CLAUDE_COLORS.textSecondary }}>
                    开始新的对话
                  </Text>
                </div>
              </div>
            ) : loading ? (
              <div style={{ display: "flex", justifyContent: "center", paddingTop: 80 }}>
                <Spin />
              </div>
            ) : (
              <div style={{ maxWidth: 768, width: "100%", padding: "24px 24px 0", flex: 1 }}>
                {displayItems.map((item, i) =>
                  item.kind === "message" ? (
                    <div key={i} style={{ marginBottom: 16 }}>
                      <ChatBubble role={item.role} content={item.content} thinking={item.thinking} images={item.images} isStreaming={item.isStreaming} />
                    </div>
                  ) : (
                    <div key={`tool-${i}`} style={{ marginBottom: 16 }}>
                      <ToolCallPanel
                        name={item.name}
                        input={item.input}
                        output={item.output}
                        status={item.status}
                      />
                    </div>
                  )
                )}
                {isStreaming && (
                  <div style={{ textAlign: "center", padding: "16px 0" }}>
                    <LoadingOutlined style={{ fontSize: 16, color: CLAUDE_COLORS.accentColor }} />
                    <Text type="secondary" style={{ marginLeft: 8, fontSize: 13 }}>思考中...</Text>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          <div style={{ padding: "16px 24px 24px", display: "flex", justifyContent: "center" }}>
            <div style={{ maxWidth: 768, width: "100%" }}>
              <div
                style={{
                  border: `1px solid ${CLAUDE_COLORS.inputBorder}`,
                  borderRadius: 16,
                  background: CLAUDE_COLORS.inputBg,
                  padding: "12px 16px",
                  transition: "border-color 0.2s, box-shadow 0.2s",
                  position: "relative",
                }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLElement).style.borderColor = "#c0c0c0";
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLElement).style.borderColor = CLAUDE_COLORS.inputBorder;
                }}
              >
                {uploadedFiles.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
                    {uploadedFiles.map((file, index) => (
                      <div
                        key={index}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          padding: "4px 10px",
                          background: "#f5f5f5",
                          borderRadius: 12,
                          fontSize: 12,
                        }}
                      >
                        <PictureOutlined style={{ fontSize: 12, color: CLAUDE_COLORS.textSecondary }} />
                        <Text style={{ fontSize: 12, maxWidth: 120 }} ellipsis>
                          {file.name}
                        </Text>
                        <Button
                          type="text"
                          size="small"
                          icon={<DeleteOutlined style={{ fontSize: 10 }} />}
                          onClick={() => removeFile(index)}
                          style={{ padding: 2, height: 18, minWidth: 18 }}
                        />
                      </div>
                    ))}
                  </div>
                )}

                {selectedKb && (
                  <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        padding: "4px 10px",
                        background: "#e6f7ff",
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                    >
                      <DatabaseOutlined style={{ fontSize: 12, color: "#1890ff" }} />
                      <Text style={{ fontSize: 12 }}>
                        {knowledgeBases.find((kb) => kb.collection_name === selectedKb)?.name || selectedKb}
                      </Text>
                      <Button
                        type="text"
                        size="small"
                        icon={<DeleteOutlined style={{ fontSize: 10 }} />}
                        onClick={() => setSelectedKb("")}
                        style={{ padding: 2, height: 18, minWidth: 18 }}
                      />
                    </div>
                  </div>
                )}

                <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                  <Dropdown
                    menu={{
                      items: [
                        {
                          key: "upload",
                          label: (
                            <Upload
                              showUploadList={false}
                              beforeUpload={handleFileUpload}
                              accept="image/*,.pdf,.doc,.docx,.txt,.py,.js,.ts,.json,.yaml,.yml"
                            >
                              <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0" }}>
                                <PictureOutlined />
                                <span>上传文件</span>
                              </div>
                            </Upload>
                          ),
                        },
                        { type: "divider" as const },
                        {
                          key: "kb",
                          label: (
                            <div style={{ display: "flex", flexDirection: "column", gap: 4, padding: "4px 0" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                <DatabaseOutlined />
                                <span>知识库</span>
                                {selectedKb && <span style={{ color: CLAUDE_COLORS.accentColor, fontSize: 12 }}>✓</span>}
                              </div>
                              {knowledgeBases.length > 0 && (
                                <div style={{ display: "flex", flexDirection: "column", gap: 2, marginLeft: 20, marginTop: 4 }}>
                                  <div
                                    style={{
                                      fontSize: 12,
                                      padding: "2px 8px",
                                      borderRadius: 4,
                                      cursor: "pointer",
                                      background: !selectedKb ? CLAUDE_COLORS.hoverBg : "transparent",
                                    }}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedKb("");
                                      setShowAttachmentMenu(false);
                                    }}
                                  >
                                    不使用知识库
                                  </div>
                                  {knowledgeBases.map((kb) => (
                                    <div
                                      key={kb.id}
                                      style={{
                                        fontSize: 12,
                                        padding: "2px 8px",
                                        borderRadius: 4,
                                        cursor: "pointer",
                                        background: selectedKb === kb.collection_name ? CLAUDE_COLORS.hoverBg : "transparent",
                                      }}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedKb(kb.collection_name);
                                        setShowAttachmentMenu(false);
                                      }}
                                    >
                                      {kb.name}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          ),
                        },
                        { type: "divider" as const },
                        {
                          key: "websearch",
                          label: (
                            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0" }}>
                              <GlobalOutlined />
                              <span>联网搜索</span>
                              <Switch
                                checked={webSearchEnabled}
                                onChange={toggleWebSearch}
                                size="small"
                                style={{ marginLeft: "auto" }}
                              />
                            </div>
                          ),
                        },
                      ],
                    }}
                    trigger={["click"]}
                    open={showAttachmentMenu}
                    onOpenChange={setShowAttachmentMenu}
                  >
                    <Button
                      type="text"
                      size="small"
                      icon={<PaperClipOutlined style={{ fontSize: 16 }} />}
                      style={{
                        padding: 4,
                        marginTop: 4,
                        background: showAttachmentMenu ? CLAUDE_COLORS.hoverBg : "transparent",
                        borderRadius: 8,
                      }}
                    />
                  </Dropdown>

                  <TextArea
                    ref={inputRef}
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Message Link..."
                    autoSize={{ minRows: 1, maxRows: 8 }}
                    disabled={isStreaming}
                    style={{
                      flex: 1,
                      border: "none",
                      boxShadow: "none",
                      resize: "none",
                      fontSize: 15,
                      lineHeight: 1.5,
                      padding: "4px 0",
                    }}
                  />

                  <Button
                    type="text"
                    size="small"
                    icon={<AudioOutlined style={{ fontSize: 16, color: isRecording ? "#ff4d4f" : CLAUDE_COLORS.textSecondary }} />}
                    onClick={toggleRecording}
                    style={{
                      padding: 4,
                      marginTop: 4,
                      background: isRecording ? "#fff1f0" : "transparent",
                      borderRadius: 8,
                    }}
                  />

                  <Button
                    type="primary"
                    icon={<SendOutlined />}
                    onClick={handleSend}
                    loading={isStreaming}
                    disabled={!inputValue.trim() && uploadedFiles.length === 0}
                    style={{
                      borderRadius: 12,
                      height: 36,
                      width: 36,
                      padding: 0,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      background: inputValue.trim() || uploadedFiles.length > 0 ? CLAUDE_COLORS.accentColor : "#e0e0e0",
                      border: "none",
                      boxShadow: "none",
                    }}
                  />
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", marginTop: 8, paddingTop: 8, borderTop: `1px solid ${CLAUDE_COLORS.inputBorder}` }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <Dropdown
                      menu={{
                        items: modelOptions.map((model) => ({
                          key: model.key,
                          label: (
                            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                <span style={{ fontSize: 13, fontWeight: selectedModel === model.key ? 600 : 400 }}>
                                  {model.label}
                                </span>
                                {selectedModel === model.key && (
                                  <span style={{ color: CLAUDE_COLORS.accentColor, fontSize: 12 }}>✓</span>
                                )}
                                {!model.supportsImages && (
                                  <span style={{ fontSize: 10, color: "#ff4d4f" }}>无图片</span>
                                )}
                              </div>
                              <span style={{ fontSize: 11, color: CLAUDE_COLORS.textSecondary }}>
                                {model.desc}
                              </span>
                            </div>
                          ),
                          onClick: () => setSelectedModel(model.key),
                        })),
                      }}
                      trigger={["click"]}
                      open={showModelMenu}
                      onOpenChange={setShowModelMenu}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 4,
                          cursor: "pointer",
                          padding: "4px 8px",
                          borderRadius: 6,
                          transition: "background 0.15s",
                        }}
                        onMouseEnter={(e) => {
                          (e.currentTarget as HTMLElement).style.background = CLAUDE_COLORS.hoverBg;
                        }}
                        onMouseLeave={(e) => {
                          (e.currentTarget as HTMLElement).style.background = "transparent";
                        }}
                      >
                        <Text style={{ fontSize: 12, color: CLAUDE_COLORS.textSecondary }}>
                          {selectedModelInfo.label}
                        </Text>
                        <DownOutlined style={{ fontSize: 10, color: CLAUDE_COLORS.textSecondary }} />
                      </div>
                    </Dropdown>
                  </div>
                </div>
              </div>

              <Text style={{ fontSize: 11, color: CLAUDE_COLORS.textSecondary, display: "block", textAlign: "center", marginTop: 8 }}>
                Link is AI and can make mistakes. Please double-check responses.
              </Text>
            </div>
          </div>
        </Content>
      </Layout>
    </Layout>
  );
}

export default ChatPage;
