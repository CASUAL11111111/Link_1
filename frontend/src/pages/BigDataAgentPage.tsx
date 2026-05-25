import { useEffect, useState, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Layout,
  Input,
  Button,
  message,
  Typography,
  Popconfirm,
  Divider,
  Avatar,
} from "antd";
import {
  PlusOutlined,
  DeleteOutlined,
  EditOutlined,
  SendOutlined,
  LogoutOutlined,
  LoadingOutlined,
  MenuOutlined,
  DatabaseOutlined,
  HddOutlined,
  CloudServerOutlined,
} from "@ant-design/icons";
import { useAuthStore } from "../stores/authStore";
import { useBigDataStore } from "../stores/bigDataStore";
import ChatBubble from "../components/ChatBubble";
import ToolCallPanel from "../components/ToolCallPanel";
import dayjs from "dayjs";

const { Sider, Content } = Layout;
const { Text, Title } = Typography;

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

type DisplayItem =
  | { kind: "message"; role: "user" | "assistant"; content: string; thinking?: string }
  | { kind: "tool"; name: string; input: string; output?: string; status: "running" | "done" };

function BigDataAgentPage() {
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  const {
    conversations,
    currentConvId,
    messages,
    isStreaming,
    loading,
    toolEvents,
    fetchConversations,
    createConversation,
    switchConversation,
    deleteConversation,
    sendMessage,
  } = useBigDataStore();

  const [inputValue, setInputValue] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<any>(null);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, toolEvents, isStreaming]);

  const handleSend = useCallback(async () => {
    const text = inputValue.trim();
    if (!text || isStreaming) return;

    const state = useBigDataStore.getState();
    let convId = state.currentConvId;
    if (!convId) {
      const conv = await createConversation();
      await switchConversation(conv.id);
      convId = conv.id;
    }
    setInputValue("");
    const updatedState = useBigDataStore.getState();
    await updatedState.sendMessage(text);
  }, [inputValue, isStreaming, createConversation, switchConversation, sendMessage]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleNewConv = async () => {
    try {
      const conv = await createConversation();
      await switchConversation(conv.id);
    } catch {
      message.error("创建对话失败");
    }
  };

  const handleEditTitle = async (id: number) => {
    const { updateBigDataConversation } = await import("../api");
    try {
      await updateBigDataConversation(id, editTitle);
      setEditingId(null);
      setEditTitle("");
      await fetchConversations();
    } catch {
      message.error("重命名失败");
    }
  };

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

  const displayItems: DisplayItem[] = [];
  const shownToolNames = new Set<string>();

  for (const msg of messages) {
    let hasThinking = false;
    let finalContent = msg.content;

    if (msg.role === "assistant" && msg.content) {
      const thinkMatch = msg.content.match(/<think>([\s\S]*?)<\/think>/);
      if (thinkMatch) {
        hasThinking = true;
        finalContent = msg.content.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
      }
    }

    displayItems.push({
      kind: "message",
      role: msg.role,
      content: finalContent,
      thinking: hasThinking ? (msg.thinking || "") : msg.thinking,
    });

    for (const te of toolEvents) {
      if (!shownToolNames.has(te.name) && te.output) {
        shownToolNames.add(te.name);
        displayItems.push({
          kind: "tool",
          name: te.name,
          input: te.input,
          output: te.output,
          status: te.status,
        });
      }
    }
  }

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
                大数据智能体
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
                          icon={<EditOutlined style={{ fontSize: 11 }} />}
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingId(conv.id);
                            setEditTitle(conv.title);
                          }}
                          style={{ padding: 2, minWidth: 24 }}
                        />
                        <Popconfirm
                          title="确定删除此对话？"
                          onConfirm={(e) => {
                            e?.stopPropagation();
                            deleteConversation(conv.id);
                          }}
                          onCancel={(e) => e?.stopPropagation()}
                        >
                          <Button
                            type="text"
                            size="small"
                            danger
                            icon={<DeleteOutlined style={{ fontSize: 11 }} />}
                            onClick={(e) => e.stopPropagation()}
                            style={{ padding: 2, minWidth: 24 }}
                          />
                        </Popconfirm>
                      </div>
                    </div>
                  ))}
                </div>
              ))}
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
                icon={<LogoutOutlined style={{ fontSize: 13 }} />}
                onClick={() => { logout(); navigate("/login"); }}
                style={{ padding: 4, borderRadius: 6 }}
              />
            </div>
          </div>
        </div>
      </Sider>

      {collapsed && (
        <Button
          type="default"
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

      <Button
        type="text"
        onClick={() => navigate("/chat")}
        style={{
          position: "absolute",
          top: 12,
          left: collapsed ? 48 : 272,
          zIndex: 100,
          fontSize: 13,
          color: CLAUDE_COLORS.textSecondary,
          borderRadius: 6,
          padding: "4px 12px",
          background: CLAUDE_COLORS.sidebarBg,
          border: `1px solid ${CLAUDE_COLORS.sidebarBorder}`,
          transition: "left 0.2s",
        }}
      >
        ← 返回 Chat
      </Button>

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
                <CloudServerOutlined style={{ fontSize: 48, color: CLAUDE_COLORS.accentColor, marginBottom: 16 }} />
                <Title level={2} style={{ color: CLAUDE_COLORS.textPrimary, fontWeight: 500, marginBottom: 8 }}>
                  大数据智能体
                </Title>
                <Text style={{ fontSize: 16, color: CLAUDE_COLORS.textSecondary }}>
                  通过自然语言查询和操作 HDFS · Hive · MySQL
                </Text>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "center", marginBottom: 24 }}>
                {[
                  { text: "列出HDFS根目录文件", icon: <HddOutlined /> },
                  { text: "查看Hive所有数据库", icon: <DatabaseOutlined /> },
                  { text: "查看MySQL数据库列表", icon: <DatabaseOutlined /> },
                  { text: "查看HDFS完整目录结构", icon: <HddOutlined /> },
                  { text: "查看market_sales表结构", icon: <DatabaseOutlined /> },
                  { text: "查询MySQL中的数据", icon: <CloudServerOutlined /> },
                ].map((item) => (
                  <Button
                    key={item.text}
                    type="default"
                    icon={item.icon}
                    onClick={async () => {
                      const store = useBigDataStore.getState();
                      if (!store.currentConvId) {
                        const conv = await createConversation();
                        await switchConversation(conv.id);
                      }
                      setInputValue(item.text);
                      inputRef.current?.focus();
                    }}
                    style={{
                      borderRadius: 20,
                      padding: "6px 16px",
                      fontSize: 13,
                      border: `1px solid ${CLAUDE_COLORS.inputBorder}`,
                      color: CLAUDE_COLORS.textPrimary,
                    }}
                  >
                    {item.text}
                  </Button>
                ))}
              </div>
            </div>
          ) : loading ? (
            <div style={{ display: "flex", justifyContent: "center", paddingTop: 80 }}>
              <LoadingOutlined style={{ fontSize: 24, color: CLAUDE_COLORS.accentColor }} />
            </div>
          ) : (
            <div style={{ maxWidth: 768, width: "100%", padding: "24px 24px 0", flex: 1 }}>
              {displayItems.map((item, i) =>
                item.kind === "message" ? (
                  <div key={i} style={{ marginBottom: 16 }}>
                    <ChatBubble role={item.role} content={item.content} thinking={item.thinking} />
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
                padding: "8px 12px",
                boxShadow: "0 2px 6px rgba(0,0,0,0.04)",
              }}
            >
              <Input.TextArea
                ref={inputRef}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="输入你的问题，如：查看 HDFS 根目录文件、查询 Hive 数据库、查看 MySQL 表结构..."
                autoSize={{ minRows: 2, maxRows: 8 }}
                style={{
                  border: "none",
                  boxShadow: "none",
                  fontSize: 15,
                  lineHeight: 1.6,
                  resize: "none",
                  padding: 0,
                  background: "transparent",
                }}
              />

              <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", marginTop: 4 }}>

                <Button
                  type="primary"
                  icon={<SendOutlined />}
                  onClick={handleSend}
                  loading={isStreaming}
                  disabled={!inputValue.trim()}
                  style={{
                    borderRadius: 12,
                    height: 36,
                    width: 36,
                    padding: 0,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    background: inputValue.trim() ? CLAUDE_COLORS.accentColor : "#e0e0e0",
                    border: "none",
                    boxShadow: "none",
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </Content>
    </Layout>
  );
}

export default BigDataAgentPage;
