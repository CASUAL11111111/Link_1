import { Typography, Collapse } from "antd";
import { UserOutlined, RobotOutlined, BulbOutlined } from "@ant-design/icons";
import ReactMarkdown from "./ReactMarkdown";

const { Text } = Typography;

interface ChatBubbleProps {
  role: "user" | "assistant" | "tool";
  content: string;
  thinking?: string;
  images?: string[];
  isStreaming?: boolean;
}

const CLAUDE_COLORS = {
  textPrimary: "#1a1a1a",
  textSecondary: "#6b6b6b",
  userBubbleBg: "#f0f0f0",
  assistantBubbleBg: "#ffffff",
  accentColor: "#6b4eff",
};

function ChatBubble({ role, content, thinking, images, isStreaming }: ChatBubbleProps) {
  if (role === "tool") return null;

  const isUser = role === "user";

  return (
    <div
      style={{
        display: "flex",
        gap: 16,
        padding: "8px 0",
        flexDirection: isUser ? "row-reverse" : "row",
      }}
    >
      <div
        style={{
          width: 28,
          height: 28,
          borderRadius: "50%",
          background: isUser ? CLAUDE_COLORS.accentColor : "#e8e4f8",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        {isUser ? (
          <UserOutlined style={{ color: "#fff", fontSize: 14 }} />
        ) : (
          <RobotOutlined style={{ color: CLAUDE_COLORS.accentColor, fontSize: 14 }} />
        )}
      </div>
      <div
        style={{
          maxWidth: "85%",
          padding: isUser ? "10px 16px" : "0",
          borderRadius: isUser ? 18 : 0,
          background: isUser ? CLAUDE_COLORS.userBubbleBg : "transparent",
          color: CLAUDE_COLORS.textPrimary,
          lineHeight: 1.7,
          wordBreak: "break-word",
          fontSize: 15,
        }}
      >
        {isUser ? (
          <div>
            {images && images.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: content ? 8 : 0 }}>
                {images.map((img, index) => (
                  <img
                    key={index}
                    src={img}
                    alt={`上传图片 ${index + 1}`}
                    style={{
                      maxWidth: 200,
                      maxHeight: 200,
                      borderRadius: 12,
                      objectFit: "cover",
                    }}
                  />
                ))}
              </div>
            )}
            {content && (
              <Text style={{ color: CLAUDE_COLORS.textPrimary, whiteSpace: "pre-wrap", fontSize: 15 }}>
                {content}
              </Text>
            )}
          </div>
        ) : (
          <div>
            {thinking && (
              <div style={{ marginBottom: content ? 12 : 0 }}>
                <Collapse
                  size="small"
                  defaultActiveKey={isStreaming && !content ? ["thinking"] : undefined}
                  style={{
                    background: "#fafafa",
                    borderRadius: 8,
                    border: "1px solid #eee",
                  }}
                  items={[
                    {
                      key: "thinking",
                      label: (
                        <span style={{ fontSize: 13, color: CLAUDE_COLORS.textSecondary }}>
                          <BulbOutlined style={{ marginRight: 6, color: "#faad14" }} />
                          思考过程
                          {isStreaming && !content && (
                            <span style={{ marginLeft: 6, fontSize: 11, color: "#999" }}>进行中...</span>
                          )}
                        </span>
                      ),
                      children: (
                        <div
                          style={{
                            fontSize: 13,
                            color: "#666",
                            whiteSpace: "pre-wrap",
                            lineHeight: 1.6,
                            maxHeight: 300,
                            overflow: "auto",
                          }}
                        >
                          {thinking}
                        </div>
                      ),
                    },
                  ]}
                />
              </div>
            )}
            {content && <ReactMarkdown content={content} />}
          </div>
        )}
      </div>
    </div>
  );
}

export default ChatBubble;
