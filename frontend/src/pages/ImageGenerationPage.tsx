import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  Layout,
  Input,
  Button,
  message,
  Typography,
  Spin,
  Tabs,
  Upload,
  Select,
  Switch,
  Image,
  Slider,
  Tag,
} from "antd";
import {
  ArrowLeftOutlined,
  PictureOutlined,
  SendOutlined,
  SwapOutlined,
  DeleteOutlined,
  InboxOutlined,
  DownloadOutlined,
  HistoryOutlined,
  ClearOutlined,
} from "@ant-design/icons";
import { useAuthStore } from "../stores/authStore";
import { textToImage, imageEdit } from "../api";

const { Content } = Layout;
const { TextArea } = Input;
const { Text, Title } = Typography;
const { Dragger } = Upload;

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

interface TtsHistoryItem {
  id: string;
  prompt: string;
  negative_prompt: string;
  size: string;
  n: number;
  images: string[];
  created_at: number;
}

interface EditHistoryItem {
  id: string;
  prompt: string;
  negative_prompt: string;
  images: string[];
  results: string[];
  size: string;
  n: number;
  created_at: number;
}

function ImageGenerationPage() {
  const navigate = useNavigate();
  const { isLoggedIn, checkAuth, loading: authLoading } = useAuthStore();
  const [activeTab, setActiveTab] = useState("text-to-image");

  const [showHistory, setShowHistory] = useState(false);
  const [ttsHistory, setTtsHistory] = useState<TtsHistoryItem[]>([]);
  const [editHistory, setEditHistory] = useState<EditHistoryItem[]>([]);

  const [ttsPrompt, setTtsPrompt] = useState("");
  const [ttsNegativePrompt, setTtsNegativePrompt] = useState("");
  const [ttsGenerating, setTtsGenerating] = useState(false);
  const [ttsImages, setTtsImages] = useState<string[]>([]);
  const [ttsSize, setTtsSize] = useState("1024*1024");
  const [ttsN, setTtsN] = useState(1);
  const [ttsPromptExtend, setTtsPromptExtend] = useState(true);

  const [editImages, setEditImages] = useState<string[]>([]);
  const [editPrompt, setEditPrompt] = useState("");
  const [editNegativePrompt, setEditNegativePrompt] = useState("");
  const [editGenerating, setEditGenerating] = useState(false);
  const [editResults, setEditResults] = useState<string[]>([]);
  const [editSize, setEditSize] = useState("1024*1024");
  const [editN, setEditN] = useState(1);
  const [editPromptExtend, setEditPromptExtend] = useState(true);

  const ttsInputRef = useRef<any>(null);
  const editInputRef = useRef<any>(null);

  useEffect(() => {
    checkAuth();
  }, []);

  useEffect(() => {
    if (isLoggedIn === false && !authLoading) {
      navigate("/login");
    }
  }, [isLoggedIn, authLoading]);

  useEffect(() => {
    const savedTtsHistory = localStorage.getItem("image_tts_history");
    if (savedTtsHistory) {
      try {
        setTtsHistory(JSON.parse(savedTtsHistory));
      } catch {
        // ignore parse errors
      }
    }

    const savedEditHistory = localStorage.getItem("image_edit_history");
    if (savedEditHistory) {
      try {
        setEditHistory(JSON.parse(savedEditHistory));
      } catch {
        // ignore parse errors
      }
    }
  }, []);

  const saveTtsHistory = (prompt: string, negativePrompt: string, size: string, n: number, images: string[]) => {
    const newItem: TtsHistoryItem = {
      id: `tts-${Date.now()}`,
      prompt,
      negative_prompt: negativePrompt,
      size,
      n,
      images,
      created_at: Date.now(),
    };
    setTtsHistory((prev) => {
      const updated = [newItem, ...prev].slice(0, 50);
      localStorage.setItem("image_tts_history", JSON.stringify(updated));
      return updated;
    });
  };

  const saveEditHistory = (prompt: string, negativePrompt: string, images: string[], results: string[], size: string, n: number) => {
    const newItem: EditHistoryItem = {
      id: `edit-${Date.now()}`,
      prompt,
      negative_prompt: negativePrompt,
      images,
      results,
      size,
      n,
      created_at: Date.now(),
    };
    setEditHistory((prev) => {
      const updated = [newItem, ...prev].slice(0, 50);
      localStorage.setItem("image_edit_history", JSON.stringify(updated));
      return updated;
    });
  };

  const deleteTtsHistory = (id: string) => {
    setTtsHistory((prev) => {
      const updated = prev.filter((item) => item.id !== id);
      localStorage.setItem("image_tts_history", JSON.stringify(updated));
      return updated;
    });
  };

  const deleteEditHistory = (id: string) => {
    setEditHistory((prev) => {
      const updated = prev.filter((item) => item.id !== id);
      localStorage.setItem("image_edit_history", JSON.stringify(updated));
      return updated;
    });
  };

  const clearAllHistory = () => {
    setTtsHistory([]);
    setEditHistory([]);
    localStorage.removeItem("image_tts_history");
    localStorage.removeItem("image_edit_history");
    message.success("历史记录已清空");
  };

  const loadTtsHistory = (item: TtsHistoryItem) => {
    setTtsPrompt(item.prompt);
    setTtsNegativePrompt(item.negative_prompt);
    setTtsSize(item.size);
    setTtsN(item.n);
    setTtsImages(item.images);
    setShowHistory(false);
    setActiveTab("text-to-image");
  };

  const loadEditHistory = (item: EditHistoryItem) => {
    setEditImages(item.images);
    setEditPrompt(item.prompt);
    setEditNegativePrompt(item.negative_prompt);
    setEditSize(item.size);
    setEditN(item.n);
    setEditResults(item.results);
    setShowHistory(false);
    setActiveTab("image-edit");
  };

  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);
    if (minutes < 1) return "刚刚";
    if (minutes < 60) return `${minutes}分钟前`;
    if (hours < 24) return `${hours}小时前`;
    if (days < 7) return `${days}天前`;
    return date.toLocaleDateString("zh-CN");
  };

  const getErrorMessage = (resp: any, fallback: string): string => {
    const code = resp?.error_code || "";
    const msg = resp?.error || "";

    if (code === "DataInspectionFailed") {
      if (msg.toLowerCase().includes("ip infringement") || msg.includes("IP") || msg.includes("侵权")) {
        return "提示词内容可能涉及知识产权保护，请修改描述后重试（如：避免使用知名品牌名、受版权保护的特定作品名称等）。";
      }
      return `内容审核未通过：${msg || "请修改提示词后重试"}`;
    }
    if (code === "sensitive" || code === "stop_sensitive" || code === "blocked") {
      return "内容审核未通过，请修改提示词后重试。";
    }
    if (code === "EmptyResult") {
      return "模型未返回任何图片，请尝试更换提示词。";
    }
    if (code) {
      return `${msg || fallback}（错误码：${code}）`;
    }
    return msg || fallback;
  };

  const handleTtsGenerate = async () => {
    if (!ttsPrompt.trim()) {
      message.warning("请输入提示词");
      return;
    }
    setTtsGenerating(true);
    setTtsImages([]);
    try {
      const resp = await textToImage({
        prompt: ttsPrompt.trim(),
        negative_prompt: ttsNegativePrompt.trim() || undefined,
        size: ttsSize,
        n: ttsN,
        prompt_extend: ttsPromptExtend,
        watermark: false,
      });
      if (resp.success && resp.images.length > 0) {
        setTtsImages(resp.images);
        saveTtsHistory(ttsPrompt.trim(), ttsNegativePrompt.trim(), ttsSize, ttsN, resp.images);
        message.success(`成功生成 ${resp.images.length} 张图片`);
      } else {
        message.error(getErrorMessage(resp, "生成失败"));
      }
    } catch (e: any) {
      message.error(e?.response?.data?.detail || "请求失败，请检查网络连接后重试");
    }
    setTtsGenerating(false);
  };

  const handleImageUpload = (file: File) => {
    if (editImages.length >= 3) {
      message.warning("最多上传3张图片");
      return false;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const base64 = e.target?.result as string;
      setEditImages((prev) => [...prev, base64]);
    };
    reader.readAsDataURL(file);
    return false;
  };

  const removeEditImage = (index: number) => {
    setEditImages((prev) => prev.filter((_, i) => i !== index));
  };

  const handleEditGenerate = async () => {
    if (editImages.length === 0) {
      message.warning("请先上传图片");
      return;
    }
    if (!editPrompt.trim()) {
      message.warning("请输入编辑指令");
      return;
    }
    setEditGenerating(true);
    setEditResults([]);
    try {
      const resp = await imageEdit({
        images: editImages,
        prompt: editPrompt.trim(),
        negative_prompt: editNegativePrompt.trim() || undefined,
        size: editSize,
        n: editN,
        prompt_extend: editPromptExtend,
        watermark: false,
      });
      if (resp.success && resp.images.length > 0) {
        setEditResults(resp.images);
        saveEditHistory(editPrompt.trim(), editNegativePrompt.trim(), editImages, resp.images, editSize, editN);
        message.success(`成功生成 ${resp.images.length} 张图片`);
      } else {
        message.error(getErrorMessage(resp, "编辑失败"));
      }
    } catch (e: any) {
      message.error(e?.response?.data?.detail || "请求失败，请检查网络连接后重试");
    }
    setEditGenerating(false);
  };

  const handleTtsKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleTtsGenerate();
    }
  };

  const handleEditKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleEditGenerate();
    }
  };

  const sizeOptions = [
    { value: "1024*1024", label: "1:1 (1024x1024)" },
    { value: "1536*1536", label: "1:1 (1536x1536)" },
    { value: "768*1152", label: "2:3 (768x1152)" },
    { value: "1024*1536", label: "2:3 (1024x1536)" },
    { value: "1152*768", label: "3:2 (1152x768)" },
    { value: "1536*1024", label: "3:2 (1536x1024)" },
    { value: "960*1280", label: "3:4 (960x1280)" },
    { value: "1080*1440", label: "3:4 (1080x1440)" },
    { value: "1280*960", label: "4:3 (1280x960)" },
    { value: "1440*1080", label: "4:3 (1440x1080)" },
    { value: "720*1280", label: "9:16 (720x1280)" },
    { value: "1080*1920", label: "9:16 (1080x1920)" },
    { value: "1280*720", label: "16:9 (1280x720)" },
    { value: "1920*1080", label: "16:9 (1920x1080)" },
    { value: "2048*2048", label: "1:1 (2048x2048)" },
  ];

  const downloadImage = async (url: string, index: number) => {
    try {
      const resp = await fetch(url);
      const blob = await resp.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = `generated-${Date.now()}-${index}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    } catch {
      message.error("下载失败");
    }
  };

  if (authLoading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100vh", background: CLAUDE_COLORS.mainBg }}>
        <Spin size="large" />
      </div>
    );
  }

  const tabItems = [
    {
      key: "text-to-image",
      label: (
        <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <PictureOutlined />
          文生图
        </span>
      ),
      children: (
        <div style={{ maxWidth: 900, margin: "0 auto", padding: "24px 24px" }}>
          <div style={{ marginBottom: 16, display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Button
              type="text"
              size="small"
              icon={<HistoryOutlined />}
              onClick={() => setShowHistory(true)}
              style={{ fontSize: 12 }}
            >
              历史记录
            </Button>
            <Button
              type="text"
              size="small"
              icon={<ClearOutlined />}
              onClick={() => {
                setTtsPrompt("");
                setTtsNegativePrompt("");
                setTtsImages([]);
              }}
              style={{ fontSize: 12 }}
            >
              清空
            </Button>
          </div>
          <div style={{ marginBottom: 24 }}>
            <Text style={{ fontSize: 14, fontWeight: 500, color: CLAUDE_COLORS.textPrimary, display: "block", marginBottom: 8 }}>
              提示词
            </Text>
            <TextArea
              ref={ttsInputRef}
              value={ttsPrompt}
              onChange={(e) => setTtsPrompt(e.target.value)}
              onKeyDown={handleTtsKeyDown}
              placeholder="描述你想生成的图像内容、风格和构图..."
              autoSize={{ minRows: 3, maxRows: 8 }}
              disabled={ttsGenerating}
              style={{
                fontSize: 15,
                lineHeight: 1.6,
                borderRadius: 12,
                border: `1px solid ${CLAUDE_COLORS.inputBorder}`,
                resize: "none",
              }}
            />
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 16, marginBottom: 24 }}>
            <div style={{ minWidth: 160 }}>
              <Text style={{ fontSize: 13, color: CLAUDE_COLORS.textSecondary, display: "block", marginBottom: 4 }}>
                输出尺寸
              </Text>
              <Select
                value={ttsSize}
                onChange={setTtsSize}
                options={sizeOptions}
                style={{ width: 200 }}
                disabled={ttsGenerating}
              />
            </div>
            <div style={{ minWidth: 120 }}>
              <Text style={{ fontSize: 13, color: CLAUDE_COLORS.textSecondary, display: "block", marginBottom: 4 }}>
                生成张数
              </Text>
              <Slider
                min={1}
                max={6}
                value={ttsN}
                onChange={setTtsN}
                style={{ width: 120, marginBottom: 0 }}
                disabled={ttsGenerating}
                marks={{ 1: "1", 3: "3", 6: "6" }}
              />
            </div>
            <div style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
              <Text style={{ fontSize: 13, color: CLAUDE_COLORS.textSecondary, display: "block", marginBottom: 4 }}>
                智能改写
              </Text>
              <Switch checked={ttsPromptExtend} onChange={setTtsPromptExtend} disabled={ttsGenerating} />
            </div>
          </div>

          <div style={{ marginBottom: 20 }}>
            <Text style={{ fontSize: 13, color: CLAUDE_COLORS.textSecondary, display: "block", marginBottom: 4 }}>
              反向提示词（可选）
            </Text>
            <Input
              value={ttsNegativePrompt}
              onChange={(e) => setTtsNegativePrompt(e.target.value)}
              placeholder="不希望出现的内容，如：低画质、模糊、畸形..."
              disabled={ttsGenerating}
              style={{
                borderRadius: 8,
                border: `1px solid ${CLAUDE_COLORS.inputBorder}`,
              }}
            />
          </div>

          <Button
            type="primary"
            icon={ttsGenerating ? undefined : <SendOutlined />}
            onClick={handleTtsGenerate}
            loading={ttsGenerating}
            disabled={!ttsPrompt.trim()}
            style={{
              borderRadius: 12,
              height: 44,
              padding: "0 32px",
              fontSize: 15,
              fontWeight: 500,
              background: ttsPrompt.trim() ? CLAUDE_COLORS.accentColor : "#e0e0e0",
              border: "none",
              boxShadow: "none",
            }}
          >
            {ttsGenerating ? "生成中..." : "生成图片"}
          </Button>

          {ttsImages.length > 0 && (
            <div style={{ marginTop: 32 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                <Text style={{ fontSize: 15, fontWeight: 500, color: CLAUDE_COLORS.textPrimary }}>
                  生成结果
                </Text>
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
                  gap: 16,
                }}
              >
                {ttsImages.map((imgUrl, idx) => (
                  <div
                    key={idx}
                    style={{
                      borderRadius: 12,
                      overflow: "hidden",
                      border: `1px solid ${CLAUDE_COLORS.inputBorder}`,
                      background: CLAUDE_COLORS.messageBg,
                    }}
                  >
                    <Image
                      src={imgUrl}
                      alt={`生成图片 ${idx + 1}`}
                      style={{ width: "100%", height: "auto", display: "block" }}
                      preview={{ mask: "点击预览" }}
                    />
                    <div style={{ display: "flex", justifyContent: "flex-end", padding: "8px 12px" }}>
                      <Button
                        type="text"
                        size="small"
                        icon={<DownloadOutlined />}
                        onClick={() => downloadImage(imgUrl, idx)}
                        style={{ fontSize: 13 }}
                      >
                        下载
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ),
    },
    {
      key: "image-edit",
      label: (
        <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <SwapOutlined />
          图像编辑
        </span>
      ),
      children: (
        <div style={{ maxWidth: 900, margin: "0 auto", padding: "24px 24px" }}>
          <div style={{ marginBottom: 16, display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Button
              type="text"
              size="small"
              icon={<HistoryOutlined />}
              onClick={() => setShowHistory(true)}
              style={{ fontSize: 12 }}
            >
              历史记录
            </Button>
            <Button
              type="text"
              size="small"
              icon={<ClearOutlined />}
              onClick={() => {
                setEditImages([]);
                setEditPrompt("");
                setEditNegativePrompt("");
                setEditResults([]);
              }}
              style={{ fontSize: 12 }}
            >
              清空
            </Button>
          </div>
          <div style={{ marginBottom: 24 }}>
            <Text style={{ fontSize: 14, fontWeight: 500, color: CLAUDE_COLORS.textPrimary, display: "block", marginBottom: 8 }}>
              上传图片（1-3张）
            </Text>
            {editImages.length > 0 && (
              <div style={{ display: "flex", gap: 12, marginBottom: 12, flexWrap: "wrap" }}>
                {editImages.map((img, idx) => (
                  <div
                    key={idx}
                    style={{
                      position: "relative",
                      width: 120,
                      height: 120,
                      borderRadius: 8,
                      overflow: "hidden",
                      border: `2px solid ${CLAUDE_COLORS.accentColor}`,
                    }}
                  >
                    <img
                      src={img}
                      alt={`上传图片 ${idx + 1}`}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                    <Button
                      type="text"
                      danger
                      size="small"
                      icon={<DeleteOutlined />}
                      onClick={() => removeEditImage(idx)}
                      style={{
                        position: "absolute",
                        top: 2,
                        right: 2,
                        background: "rgba(255,255,255,0.9)",
                        borderRadius: 4,
                        padding: 2,
                        height: 24,
                        minWidth: 24,
                      }}
                    />
                  </div>
                ))}
              </div>
            )}
            <Dragger
              multiple
              showUploadList={false}
              beforeUpload={handleImageUpload}
              accept="image/*"
              disabled={editImages.length >= 3 || editGenerating}
              style={{
                borderRadius: 12,
                border: `2px dashed ${editImages.length >= 3 ? CLAUDE_COLORS.inputBorder : CLAUDE_COLORS.accentColor}`,
                background: CLAUDE_COLORS.messageBg,
                padding: "32px 24px",
              }}
            >
              <p className="ant-upload-drag-icon">
                <InboxOutlined style={{ fontSize: 36, color: editImages.length >= 3 ? CLAUDE_COLORS.textSecondary : CLAUDE_COLORS.accentColor }} />
              </p>
              <p style={{ fontSize: 14, color: CLAUDE_COLORS.textPrimary }}>
                点击或拖拽图片到此处上传
              </p>
              <p style={{ fontSize: 12, color: CLAUDE_COLORS.textSecondary }}>
                支持 JPG、PNG、WEBP 等格式，最多 3 张
              </p>
            </Dragger>
          </div>

          <div style={{ marginBottom: 24 }}>
            <Text style={{ fontSize: 14, fontWeight: 500, color: CLAUDE_COLORS.textPrimary, display: "block", marginBottom: 8 }}>
              编辑指令
            </Text>
            <TextArea
              ref={editInputRef}
              value={editPrompt}
              onChange={(e) => setEditPrompt(e.target.value)}
              onKeyDown={handleEditKeyDown}
              placeholder="描述你希望对图片做出的修改，如：将背景改为蓝天白云..."
              autoSize={{ minRows: 3, maxRows: 8 }}
              disabled={editGenerating}
              style={{
                fontSize: 15,
                lineHeight: 1.6,
                borderRadius: 12,
                border: `1px solid ${CLAUDE_COLORS.inputBorder}`,
                resize: "none",
              }}
            />
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 16, marginBottom: 24 }}>
            <div style={{ minWidth: 160 }}>
              <Text style={{ fontSize: 13, color: CLAUDE_COLORS.textSecondary, display: "block", marginBottom: 4 }}>
                输出尺寸
              </Text>
              <Select
                value={editSize}
                onChange={setEditSize}
                options={sizeOptions}
                style={{ width: 200 }}
                disabled={editGenerating}
              />
            </div>
            <div style={{ minWidth: 120 }}>
              <Text style={{ fontSize: 13, color: CLAUDE_COLORS.textSecondary, display: "block", marginBottom: 4 }}>
                生成张数
              </Text>
              <Slider
                min={1}
                max={6}
                value={editN}
                onChange={setEditN}
                style={{ width: 120, marginBottom: 0 }}
                disabled={editGenerating}
                marks={{ 1: "1", 3: "3", 6: "6" }}
              />
            </div>
            <div style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
              <Text style={{ fontSize: 13, color: CLAUDE_COLORS.textSecondary, display: "block", marginBottom: 4 }}>
                智能改写
              </Text>
              <Switch checked={editPromptExtend} onChange={setEditPromptExtend} disabled={editGenerating} />
            </div>
          </div>

          <div style={{ marginBottom: 20 }}>
            <Text style={{ fontSize: 13, color: CLAUDE_COLORS.textSecondary, display: "block", marginBottom: 4 }}>
              反向提示词（可选）
            </Text>
            <Input
              value={editNegativePrompt}
              onChange={(e) => setEditNegativePrompt(e.target.value)}
              placeholder="不希望出现的内容，如：低画质、模糊、畸形..."
              disabled={editGenerating}
              style={{
                borderRadius: 8,
                border: `1px solid ${CLAUDE_COLORS.inputBorder}`,
              }}
            />
          </div>

          <Button
            type="primary"
            icon={editGenerating ? undefined : <SwapOutlined />}
            onClick={handleEditGenerate}
            loading={editGenerating}
            disabled={editImages.length === 0 || !editPrompt.trim()}
            style={{
              borderRadius: 12,
              height: 44,
              padding: "0 32px",
              fontSize: 15,
              fontWeight: 500,
              background: editImages.length > 0 && editPrompt.trim() ? CLAUDE_COLORS.accentColor : "#e0e0e0",
              border: "none",
              boxShadow: "none",
            }}
          >
            {editGenerating ? "编辑中..." : "开始编辑"}
          </Button>

          {editResults.length > 0 && (
            <div style={{ marginTop: 32 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                <Text style={{ fontSize: 15, fontWeight: 500, color: CLAUDE_COLORS.textPrimary }}>
                  编辑结果
                </Text>
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
                  gap: 16,
                }}
              >
                {editResults.map((imgUrl, idx) => (
                  <div
                    key={idx}
                    style={{
                      borderRadius: 12,
                      overflow: "hidden",
                      border: `1px solid ${CLAUDE_COLORS.inputBorder}`,
                      background: CLAUDE_COLORS.messageBg,
                    }}
                  >
                    <Image
                      src={imgUrl}
                      alt={`编辑结果 ${idx + 1}`}
                      style={{ width: "100%", height: "auto", display: "block" }}
                      preview={{ mask: "点击预览" }}
                    />
                    <div style={{ display: "flex", justifyContent: "flex-end", padding: "8px 12px" }}>
                      <Button
                        type="text"
                        size="small"
                        icon={<DownloadOutlined />}
                        onClick={() => downloadImage(imgUrl, idx)}
                        style={{ fontSize: 13 }}
                      >
                        下载
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ),
    },
  ];

  return (
    <Layout style={{ height: "100vh", background: CLAUDE_COLORS.mainBg }}>
      <Content style={{ display: "flex", flexDirection: "column", height: "100vh", overflow: "auto" }}>
        <div
          style={{
            borderBottom: `1px solid ${CLAUDE_COLORS.sidebarBorder}`,
            padding: "12px 24px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            background: CLAUDE_COLORS.sidebarBg,
            flexShrink: 0,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <Button
              type="text"
              icon={<ArrowLeftOutlined style={{ fontSize: 16 }} />}
              onClick={() => navigate("/chat")}
              style={{ padding: 4, borderRadius: 6 }}
            />
            <Title level={5} style={{ margin: 0, fontSize: 16, fontWeight: 600, color: CLAUDE_COLORS.textPrimary }}>
              图像生成
            </Title>
          </div>
          <Text style={{ fontSize: 13, color: CLAUDE_COLORS.textSecondary }}>
            基于 Qwen-Image-2.0-Pro
          </Text>
        </div>

        <div style={{ flex: 1, overflow: "auto" }}>
          <Tabs
            activeKey={activeTab}
            onChange={setActiveTab}
            items={tabItems}
            size="large"
            tabBarStyle={{
              padding: "0 24px",
              marginBottom: 0,
              borderBottom: `1px solid ${CLAUDE_COLORS.sidebarBorder}`,
            }}
          />
        </div>
      </Content>

      {showHistory && (
        <>
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(0,0,0,0.3)",
              zIndex: 100,
            }}
            onClick={() => setShowHistory(false)}
          />
          <div
            style={{
              position: "absolute",
              top: 0,
              right: 0,
              width: 420,
              height: "100%",
              background: CLAUDE_COLORS.mainBg,
              boxShadow: "-4px 0 16px rgba(0,0,0,0.1)",
              zIndex: 101,
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div style={{ padding: "16px", borderBottom: `1px solid ${CLAUDE_COLORS.sidebarBorder}`, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ fontSize: 16, fontWeight: 600, color: CLAUDE_COLORS.textPrimary }}>
                历史记录
              </Text>
              <div style={{ display: "flex", gap: 8 }}>
                <Button
                  type="text"
                  size="small"
                  danger
                  onClick={clearAllHistory}
                  style={{ fontSize: 12 }}
                >
                  清空全部
                </Button>
                <Button
                  type="text"
                  size="small"
                  onClick={() => setShowHistory(false)}
                  style={{ fontSize: 12 }}
                >
                  关闭
                </Button>
              </div>
            </div>

            <div style={{ flex: 1, overflow: "auto", padding: 16 }}>
              <Tabs
                defaultActiveKey="tts"
                size="small"
                items={[
                  {
                    key: "tts",
                    label: `文生图 (${ttsHistory.length})`,
                    children: (
                      <div>
                        {ttsHistory.length === 0 ? (
                          <div style={{ textAlign: "center", padding: "40px 0", color: CLAUDE_COLORS.textSecondary }}>
                            <HistoryOutlined style={{ fontSize: 32, marginBottom: 8, display: "block" }} />
                            <Text>暂无文生图历史记录</Text>
                          </div>
                        ) : (
                          ttsHistory.map((item) => (
                            <div
                              key={item.id}
                              style={{
                                padding: 12,
                                marginBottom: 8,
                                borderRadius: 8,
                                border: `1px solid ${CLAUDE_COLORS.sidebarBorder}`,
                                background: CLAUDE_COLORS.messageBg,
                                cursor: "pointer",
                              }}
                              onClick={() => loadTtsHistory(item)}
                            >
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                                <Tag color="blue" style={{ margin: 0 }}>
                                  {item.size} · {item.n}张
                                </Tag>
                                <div style={{ display: "flex", gap: 4 }}>
                                  <Button
                                    type="text"
                                    size="small"
                                    icon={<DeleteOutlined style={{ fontSize: 12 }} />}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      deleteTtsHistory(item.id);
                                    }}
                                    style={{ fontSize: 12, padding: "2px 4px", height: "auto" }}
                                  />
                                </div>
                              </div>
                              <Text style={{ fontSize: 13, color: CLAUDE_COLORS.textPrimary, display: "block", marginBottom: 8 }}>
                                {item.prompt.slice(0, 60)}...
                              </Text>
                              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                                {item.images.map((img, idx) => (
                                  <img
                                    key={idx}
                                    src={img}
                                    alt={`tts-${idx}`}
                                    style={{
                                      width: 80,
                                      height: 80,
                                      objectFit: "cover",
                                      borderRadius: 6,
                                      cursor: "pointer",
                                    }}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      window.open(img, "_blank");
                                    }}
                                  />
                                ))}
                              </div>
                              <Text style={{ fontSize: 11, color: CLAUDE_COLORS.textSecondary, display: "block", marginTop: 8 }}>
                                {formatTime(item.created_at)}
                              </Text>
                            </div>
                          ))
                        )}
                      </div>
                    ),
                  },
                  {
                    key: "edit",
                    label: `图像编辑 (${editHistory.length})`,
                    children: (
                      <div>
                        {editHistory.length === 0 ? (
                          <div style={{ textAlign: "center", padding: "40px 0", color: CLAUDE_COLORS.textSecondary }}>
                            <HistoryOutlined style={{ fontSize: 32, marginBottom: 8, display: "block" }} />
                            <Text>暂无图像编辑历史记录</Text>
                          </div>
                        ) : (
                          editHistory.map((item) => (
                            <div
                              key={item.id}
                              style={{
                                padding: 12,
                                marginBottom: 8,
                                borderRadius: 8,
                                border: `1px solid ${CLAUDE_COLORS.sidebarBorder}`,
                                background: CLAUDE_COLORS.messageBg,
                                cursor: "pointer",
                              }}
                              onClick={() => loadEditHistory(item)}
                            >
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                                <Tag color="green" style={{ margin: 0 }}>
                                  {item.size} · {item.n}张
                                </Tag>
                                <Button
                                  type="text"
                                  size="small"
                                  icon={<DeleteOutlined style={{ fontSize: 12 }} />}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    deleteEditHistory(item.id);
                                  }}
                                  style={{ fontSize: 12, padding: "2px 4px", height: "auto" }}
                                />
                              </div>
                              <Text style={{ fontSize: 13, color: CLAUDE_COLORS.textPrimary, display: "block", marginBottom: 8 }}>
                                {item.prompt.slice(0, 60)}...
                              </Text>
                              <Text style={{ fontSize: 12, color: CLAUDE_COLORS.textSecondary, display: "block", marginBottom: 8 }}>
                                原图: {item.images.length}张 → 结果: {item.results.length}张
                              </Text>
                              <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                                {item.images.slice(0, 2).map((img, idx) => (
                                  <img
                                    key={`orig-${idx}`}
                                    src={img}
                                    alt={`orig-${idx}`}
                                    style={{
                                      width: 40,
                                      height: 40,
                                      objectFit: "cover",
                                      borderRadius: 4,
                                      border: "1px solid #ccc",
                                    }}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      window.open(img, "_blank");
                                    }}
                                  />
                                ))}
                                <Text style={{ fontSize: 12, color: CLAUDE_COLORS.textSecondary, alignSelf: "center" }}>→</Text>
                                {item.results.slice(0, 2).map((img, idx) => (
                                  <img
                                    key={`res-${idx}`}
                                    src={img}
                                    alt={`res-${idx}`}
                                    style={{
                                      width: 40,
                                      height: 40,
                                      objectFit: "cover",
                                      borderRadius: 4,
                                    }}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      window.open(img, "_blank");
                                    }}
                                  />
                                ))}
                              </div>
                              <Text style={{ fontSize: 11, color: CLAUDE_COLORS.textSecondary, display: "block", marginTop: 8 }}>
                                {formatTime(item.created_at)}
                              </Text>
                            </div>
                          ))
                        )}
                      </div>
                    ),
                  },
                ]}
              />
            </div>
          </div>
        </>
      )}
    </Layout>
  );
}

export default ImageGenerationPage;
