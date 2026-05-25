import { Collapse, Tag, Typography, Image } from "antd";
import {
  ToolOutlined,
  LoadingOutlined,
  CheckCircleOutlined,
} from "@ant-design/icons";

const { Text, Paragraph } = Typography;

interface ToolCallProps {
  name: string;
  input: string;
  output?: string;
  status: "running" | "done";
}

const CLAUDE_COLORS = {
  textPrimary: "#1a1a1a",
  textSecondary: "#6b6b6b",
  toolBg: "#f9f9f9",
  toolBorder: "#e5e5e5",
  accentColor: "#6b4eff",
};

function parseOutput(output: string | undefined): { text: string; images: string[] } {
  if (!output) return { text: "", images: [] };
  try {
    const parsed = JSON.parse(output);
    if (parsed && typeof parsed === "object" && typeof parsed.text === "string") {
      return {
        text: parsed.text,
        images: Array.isArray(parsed.images) ? parsed.images : [],
      };
    }
  } catch {}
  return { text: output, images: [] };
}

function ToolCallPanel({ name, input, output, status }: ToolCallProps) {
  const { text, images } = parseOutput(output);

  return (
    <div
      style={{
        margin: "8px 0",
        padding: "10px 14px",
        background: CLAUDE_COLORS.toolBg,
        borderRadius: 10,
        border: `1px solid ${CLAUDE_COLORS.toolBorder}`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
        {status === "running" ? (
          <LoadingOutlined style={{ color: CLAUDE_COLORS.accentColor, fontSize: 14 }} />
        ) : (
          <CheckCircleOutlined style={{ color: "#52c41a", fontSize: 14 }} />
        )}
        <Text strong style={{ fontSize: 13, color: CLAUDE_COLORS.textPrimary }}>
          <ToolOutlined style={{ marginRight: 4, fontSize: 12 }} />
          {name}
        </Text>
        <Tag
          color={status === "running" ? "processing" : "success"}
          style={{ fontSize: 11, borderRadius: 4 }}
        >
          {status === "running" ? "执行中" : "完成"}
        </Tag>
      </div>
      <Collapse
        size="small"
        ghost
        items={[
          {
            key: "input",
            label: <Text type="secondary" style={{ fontSize: 12 }}>输入参数</Text>,
            children: <Paragraph code style={{ fontSize: 12, margin: 0 }}>{input}</Paragraph>,
          },
          ...(output
            ? [
                {
                  key: "output",
                  label: <Text type="secondary" style={{ fontSize: 12 }}>返回结果</Text>,
                  children: (
                    <div>
                      <Paragraph style={{ fontSize: 12, whiteSpace: "pre-wrap", margin: 0 }}>
                        {text}
                      </Paragraph>
                      {images.length > 0 && (
                        <div
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            gap: 8,
                            marginTop: 10,
                          }}
                        >
                          {images.map((img, i) => (
                            <Image
                              key={i}
                              src={img}
                              alt={`结果图片 ${i + 1}`}
                              width={120}
                              height={120}
                              style={{ objectFit: "cover", borderRadius: 8 }}
                              preview={{ mask: "预览" }}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  ),
                },
              ]
            : []),
        ]}
      />
    </div>
  );
}

export default ToolCallPanel;
