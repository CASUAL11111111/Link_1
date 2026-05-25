import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Layout,
  Input,
  Button,
  message,
  Typography,
  Spin,
  Tabs,
  Select,
  Switch,
  Slider,
  Tag,
  Tooltip,
} from "antd";
import {
  ArrowLeftOutlined,
  SendOutlined,
  SwapOutlined,
  DeleteOutlined,
  InboxOutlined,
  DownloadOutlined,
  PlayCircleOutlined,
  AudioOutlined,
  PictureOutlined,
  LinkOutlined,
  ReloadOutlined,
  FileTextOutlined,
  EditOutlined,
  RobotOutlined,
  BulbOutlined,
  ClearOutlined,
  CopyOutlined,
  HistoryOutlined,
} from "@ant-design/icons";
import { useAuthStore } from "../stores/authStore";
import ReactMarkdown from "../components/ReactMarkdown";
import {
  videoGeneration,
  videoScriptChatStream,
  textRewrite,
  frameGeneration,
  queryVideoTask,
} from "../api";

const { Content } = Layout;
const { TextArea } = Input;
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

const VALID_IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/bmp", "image/webp"];

const VIDEO_TYPES = [
  { value: "travel", label: "旅游" },
  { value: "nature", label: "自然风光" },
  { value: "food", label: "美食" },
  { value: "dance", label: "舞蹈" },
  { value: "tech", label: "科技" },
  { value: "education", label: "教育" },
  { value: "vlog", label: "Vlog" },
  { value: "commercial", label: "商业广告" },
];

interface ScriptHistoryItem {
  id: string;
  video_type: string;
  messages: { role: string; content: string }[];
  created_at: number;
}

interface FrameHistoryItem {
  id: string;
  prompt: string;
  frame_type: string;
  images: string[];
  created_at: number;
}

interface VideoHistoryItem {
  id: string;
  task_id: string;
  video_url: string;
  prompt: string;
  media_types: string[];
  resolution: string;
  duration: number;
  created_at: number;
}

function VideoGenerationPage() {
  const navigate = useNavigate();
  const { isLoggedIn, checkAuth, loading: authLoading } = useAuthStore();

  const [activeTab, setActiveTab] = useState("script");

  const [scriptVideoType, setScriptVideoType] = useState<string>("travel");
  const [scriptMessages, setScriptMessages] = useState<{ role: string; content: string }[]>([]);
  const [scriptInput, setScriptInput] = useState("");
  const [scriptStreaming, setScriptStreaming] = useState(false);
  const [conversationId] = useState(() => `script-${Date.now()}`);

  const [framePrompt, setFramePrompt] = useState("");
  const [frameGenerating, setFrameGenerating] = useState(false);
  const [frameImages, setFrameImages] = useState<string[]>([]);
  const [frameType, setFrameType] = useState("first_frame");
  const [frameSize, setFrameSize] = useState("1024*1024");
  const [framePromptExtend, setFramePromptExtend] = useState(true);
  const [frameWatermark, setFrameWatermark] = useState(false);
  const [rewriting, setRewriting] = useState(false);

  const [videoPrompt, setVideoPrompt] = useState("");
  const [videoNegativePrompt, setVideoNegativePrompt] = useState("");
  const [videoResolution, setVideoResolution] = useState("1080P");
  const [videoDuration, setVideoDuration] = useState(5);
  const [videoPromptExtend, setVideoPromptExtend] = useState(true);
  const [videoWatermark, setVideoWatermark] = useState(false);
  const [videoSeed, setVideoSeed] = useState<number | undefined>(undefined);
  const [videoTab, setVideoTab] = useState("first-frame");

  const [firstFrame, setFirstFrame] = useState<string>("");
  const [firstFrameUrl, setFirstFrameUrl] = useState("");
  const [lastFrame, setLastFrame] = useState<string>("");
  const [lastFrameUrl, setLastFrameUrl] = useState("");
  const [drivingAudioUrl, setDrivingAudioUrl] = useState("");
  const [firstClipUrl, setFirstClipUrl] = useState("");

  const [videoGenerating, setVideoGenerating] = useState(false);
  const [videoUrl, setVideoUrl] = useState<string>("");
  const [videoTaskId, setVideoTaskId] = useState<string>("");
  const [videoTaskStatus, setVideoTaskStatus] = useState<string>("");

  const [showHistory, setShowHistory] = useState(false);
  const [scriptHistory, setScriptHistory] = useState<ScriptHistoryItem[]>([]);
  const [frameHistory, setFrameHistory] = useState<FrameHistoryItem[]>([]);
  const [videoHistory, setVideoHistory] = useState<VideoHistoryItem[]>([]);

  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const scriptInputRef = useRef<any>(null);
  const scriptMessagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    checkAuth();
  }, []);

  useEffect(() => {
    if (isLoggedIn === false && !authLoading) {
      navigate("/login");
    }
  }, [isLoggedIn, authLoading]);

  useEffect(() => {
    scriptMessagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [scriptMessages]);

  useEffect(() => {
    const savedTaskId = localStorage.getItem("video_task_id");
    if (savedTaskId) {
      setVideoTaskId(savedTaskId);
      setVideoGenerating(true);
      setVideoTaskStatus("RUNNING");
      startPolling(savedTaskId);
    }

    const savedScriptHistory = localStorage.getItem("video_script_history");
    if (savedScriptHistory) {
      try {
        setScriptHistory(JSON.parse(savedScriptHistory));
      } catch {
        // ignore parse errors
      }
    }

    const savedFrameHistory = localStorage.getItem("video_frame_history");
    if (savedFrameHistory) {
      try {
        setFrameHistory(JSON.parse(savedFrameHistory));
      } catch {
        // ignore parse errors
      }
    }

    const savedVideoHistory = localStorage.getItem("video_history");
    if (savedVideoHistory) {
      try {
        setVideoHistory(JSON.parse(savedVideoHistory));
      } catch {
        // ignore parse errors
      }
    }

    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
      }
    };
  }, []);

  const startPolling = (taskId: string) => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
    }
    pollTimerRef.current = setInterval(async () => {
      try {
        const result = await queryVideoTask(taskId);
        if (result.success) {
          setVideoTaskStatus(result.task_status);
          if (result.task_status === "SUCCEEDED" && result.video_url) {
            setVideoUrl(result.video_url);
            setVideoGenerating(false);
            localStorage.removeItem("video_task_id");
            if (pollTimerRef.current) {
              clearInterval(pollTimerRef.current);
            }
            saveVideoHistory(taskId, result.video_url, videoPrompt.trim(), buildVideoMedia().map((m) => m.type), videoResolution, videoDuration);
            message.success("视频生成成功！");
          } else if (result.task_status === "FAILED") {
            setVideoGenerating(false);
            localStorage.removeItem("video_task_id");
            if (pollTimerRef.current) {
              clearInterval(pollTimerRef.current);
            }
            message.error(result.error || "视频生成失败");
          }
        }
      } catch {
        // ignore errors during polling
      }
    }, 10000);
  };

  const resetVideoMedia = () => {
    setFirstFrame("");
    setFirstFrameUrl("");
    setLastFrame("");
    setLastFrameUrl("");
    setDrivingAudioUrl("");
    setFirstClipUrl("");
    setVideoUrl("");
    setVideoTaskId("");
    setVideoTaskStatus("");
    setVideoGenerating(false);
    localStorage.removeItem("video_task_id");
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  const saveScriptHistory = (messages: { role: string; content: string }[], videoType: string) => {
    const newItem: ScriptHistoryItem = {
      id: `script-${Date.now()}`,
      video_type: videoType,
      messages,
      created_at: Date.now(),
    };
    setScriptHistory((prev) => {
      const updated = [newItem, ...prev].slice(0, 50);
      localStorage.setItem("video_script_history", JSON.stringify(updated));
      return updated;
    });
  };

  const saveFrameHistory = (prompt: string, frameType: string, images: string[]) => {
    const newItem: FrameHistoryItem = {
      id: `frame-${Date.now()}`,
      prompt,
      frame_type: frameType,
      images,
      created_at: Date.now(),
    };
    setFrameHistory((prev) => {
      const updated = [newItem, ...prev].slice(0, 50);
      localStorage.setItem("video_frame_history", JSON.stringify(updated));
      return updated;
    });
  };

  const saveVideoHistory = (taskId: string, videoUrl: string, prompt: string, mediaTypes: string[], resolution: string, duration: number) => {
    const newItem: VideoHistoryItem = {
      id: `video-${Date.now()}`,
      task_id: taskId,
      video_url: videoUrl,
      prompt,
      media_types: mediaTypes,
      resolution,
      duration,
      created_at: Date.now(),
    };
    setVideoHistory((prev) => {
      const updated = [newItem, ...prev].slice(0, 50);
      localStorage.setItem("video_history", JSON.stringify(updated));
      return updated;
    });
  };

  const deleteScriptHistory = (id: string) => {
    setScriptHistory((prev) => {
      const updated = prev.filter((item) => item.id !== id);
      localStorage.setItem("video_script_history", JSON.stringify(updated));
      return updated;
    });
  };

  const deleteFrameHistory = (id: string) => {
    setFrameHistory((prev) => {
      const updated = prev.filter((item) => item.id !== id);
      localStorage.setItem("video_frame_history", JSON.stringify(updated));
      return updated;
    });
  };

  const deleteVideoHistory = (id: string) => {
    setVideoHistory((prev) => {
      const updated = prev.filter((item) => item.id !== id);
      localStorage.setItem("video_history", JSON.stringify(updated));
      return updated;
    });
  };

  const clearAllHistory = () => {
    setScriptHistory([]);
    setFrameHistory([]);
    setVideoHistory([]);
    localStorage.removeItem("video_script_history");
    localStorage.removeItem("video_frame_history");
    localStorage.removeItem("video_history");
    message.success("历史记录已清空");
  };

  const loadScriptHistory = (item: ScriptHistoryItem) => {
    setScriptMessages(item.messages);
    setScriptVideoType(item.video_type);
    setShowHistory(false);
    setActiveTab("script");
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

  const handleCopyScript = useCallback((content: string) => {
    navigator.clipboard.writeText(content).then(() => {
      message.success("已复制到剪贴板");
    }).catch(() => {
      message.error("复制失败");
    });
  }, []);

  const handleImageToBase64 = (file: File, setter: (val: string) => void) => {
    if (!VALID_IMAGE_TYPES.includes(file.type)) {
      message.warning("仅支持 JPG、PNG、BMP、WEBP 格式的图片");
      return false;
    }
    if (file.size > 20 * 1024 * 1024) {
      message.warning("图片大小不能超过 20MB");
      return false;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const base64 = e.target?.result as string;
      setter(base64);
    };
    reader.readAsDataURL(file);
    return false;
  };

  const handleScriptSend = async () => {
    if (!scriptInput.trim() || scriptStreaming) return;

    const userMsg = scriptInput.trim();
    setScriptInput("");
    setScriptMessages((prev) => [...prev, { role: "user", content: userMsg }]);
    setScriptStreaming(true);

    let assistantContent = "";
    setScriptMessages((prev) => [...prev, { role: "assistant", content: "" }]);

    try {
      await videoScriptChatStream(
        {
          message: userMsg,
          video_type: scriptVideoType,
          conversation_id: conversationId,
        },
        (chunk) => {
          assistantContent += chunk;
          setScriptMessages((prev) => {
            const updated = [...prev];
            const lastIdx = updated.length - 1;
            if (updated[lastIdx]?.role === "assistant") {
              updated[lastIdx] = { ...updated[lastIdx], content: assistantContent };
            }
            return updated;
          });
        },
        () => {
          setScriptStreaming(false);
          if (scriptMessages.length > 0 && scriptMessages[0]?.role === "user") {
            saveScriptHistory(scriptMessages, scriptVideoType);
          }
        },
        (error) => {
          message.error(error);
          setScriptStreaming(false);
          setScriptMessages((prev) => prev.slice(0, -1));
        },
      );
    } catch (e: any) {
      message.error(e?.response?.data?.detail || "请求失败");
      setScriptStreaming(false);
      setScriptMessages((prev) => prev.slice(0, -1));
    }
  };

  const handleScriptKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleScriptSend();
    }
  };

  const handleRewrite = async () => {
    if (!framePrompt.trim()) {
      message.warning("请先输入画面描述");
      return;
    }
    setRewriting(true);
    try {
      const resp = await textRewrite({ text: framePrompt });
      if (resp.success && resp.rewritten_text) {
        setFramePrompt(resp.rewritten_text);
        message.success("提示词已优化");
      } else {
        message.error(resp.error || "改写失败");
      }
    } catch (e: any) {
      message.error(e?.response?.data?.detail || "请求失败");
    }
    setRewriting(false);
  };

  const handleFrameGenerate = async () => {
    if (!framePrompt.trim()) {
      message.warning("请先输入画面描述");
      return;
    }
    setFrameGenerating(true);
    setFrameImages([]);
    try {
      if (frameType === "both") {
        const firstResp = await frameGeneration({
          prompt: framePrompt.trim(),
          frame_type: "first_frame",
          size: frameSize,
          prompt_extend: framePromptExtend,
          watermark: frameWatermark,
        });
        const lastResp = await frameGeneration({
          prompt: framePrompt.trim(),
          frame_type: "last_frame",
          size: frameSize,
          prompt_extend: framePromptExtend,
          watermark: frameWatermark,
        });
        const allImages = [...(firstResp.images || []), ...(lastResp.images || [])];
        if (allImages.length > 0) {
          setFrameImages(allImages);
          saveFrameHistory(framePrompt.trim(), "both", allImages);
          message.success("首尾帧图片生成成功！");
        } else {
          message.error("生成失败");
        }
      } else {
        const resp = await frameGeneration({
          prompt: framePrompt.trim(),
          frame_type: frameType,
          size: frameSize,
          prompt_extend: framePromptExtend,
          watermark: frameWatermark,
        });
        if (resp.success && resp.images?.length) {
          setFrameImages(resp.images);
          saveFrameHistory(framePrompt.trim(), frameType, resp.images);
          message.success("图片生成成功！");
        } else {
          message.error(resp.error || "生成失败");
        }
      }
    } catch (e: any) {
      message.error(e?.response?.data?.detail || "请求失败");
    }
    setFrameGenerating(false);
  };

  const buildVideoMedia = () => {
    const media: { type: string; url: string }[] = [];
    if (videoTab === "first-frame") {
      const frameSrc = firstFrame || firstFrameUrl;
      if (frameSrc) media.push({ type: "first_frame", url: frameSrc });
      if (drivingAudioUrl) media.push({ type: "driving_audio", url: drivingAudioUrl });
    } else if (videoTab === "first-last-frame") {
      const firstSrc = firstFrame || firstFrameUrl;
      const lastSrc = lastFrame || lastFrameUrl;
      if (firstSrc) media.push({ type: "first_frame", url: firstSrc });
      if (lastSrc) media.push({ type: "last_frame", url: lastSrc });
      if (drivingAudioUrl) media.push({ type: "driving_audio", url: drivingAudioUrl });
    } else if (videoTab === "video-continue") {
      if (firstClipUrl) media.push({ type: "first_clip", url: firstClipUrl });
      if (lastFrame || lastFrameUrl) media.push({ type: "last_frame", url: lastFrame || lastFrameUrl });
    }
    return media;
  };

  const handleVideoGenerate = async () => {
    const media = buildVideoMedia();
    if (media.length === 0) {
      message.warning("请提供媒体素材");
      return;
    }
    if (videoTab === "first-last-frame" && media.filter((m) => m.type === "first_frame" || m.type === "last_frame").length < 2) {
      message.warning("首尾帧模式需要同时提供首帧和尾帧");
      return;
    }

    setVideoGenerating(true);
    setVideoUrl("");
    setVideoTaskId("");
    setVideoTaskStatus("PENDING");
    try {
      const resp = await videoGeneration({
        prompt: videoPrompt.trim() || undefined,
        negative_prompt: videoNegativePrompt.trim() || undefined,
        media,
        resolution: videoResolution,
        duration: videoDuration,
        prompt_extend: videoPromptExtend,
        watermark: videoWatermark,
        seed: videoSeed,
      });
      if (resp.success && resp.task_id) {
        setVideoTaskId(resp.task_id);
        localStorage.setItem("video_task_id", resp.task_id);
        startPolling(resp.task_id);
        message.info("视频生成任务已提交，正在处理中...");
      } else {
        setVideoGenerating(false);
        message.error(resp.error || "生成失败");
      }
    } catch (e: any) {
      setVideoGenerating(false);
      message.error(e?.response?.data?.detail || "请求失败");
    }
  };

  const handleVideoKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleVideoGenerate();
    }
  };

  const downloadVideo = async () => {
    if (!videoUrl) return;
    try {
      const resp = await fetch(videoUrl);
      const blob = await resp.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = `generated-video-${Date.now()}.mp4`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    } catch {
      message.error("下载失败");
    }
  };

  const downloadImage = (url: string, index: number) => {
    const a = document.createElement("a");
    a.href = url;
    a.download = `generated-frame-${index + 1}.png`;
    a.target = "_blank";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  if (authLoading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100vh", background: CLAUDE_COLORS.mainBg }}>
        <Spin size="large" />
      </div>
    );
  }

  const mainTabs = [
    {
      key: "script",
      label: (
        <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <FileTextOutlined />
          视频脚本
        </span>
      ),
    },
    {
      key: "frame",
      label: (
        <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <PictureOutlined />
          首尾帧生成
        </span>
      ),
    },
    {
      key: "video",
      label: (
        <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <PlayCircleOutlined />
          视频生成
        </span>
      ),
    },
  ];

  const renderScriptTab = () => (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", maxWidth: 800, margin: "0 auto" }}>
      <div style={{ padding: "16px 16px 8px", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <Text style={{ fontSize: 14, fontWeight: 500, color: CLAUDE_COLORS.textPrimary }}>
          视频类型
        </Text>
        <Select
          value={scriptVideoType}
          onChange={setScriptVideoType}
          options={VIDEO_TYPES}
          style={{ width: 140 }}
          size="small"
        />
        <Tag color="blue" icon={<RobotOutlined />}>
          qwen3.7-max
        </Tag>
        <div style={{ flex: 1 }} />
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
            setScriptMessages([]);
            setScriptInput("");
          }}
          style={{ fontSize: 12 }}
        >
          清空对话
        </Button>
      </div>

      <div style={{ flex: 1, overflow: "auto", padding: "8px 16px" }}>
        {scriptMessages.length === 0 && (
          <div style={{ textAlign: "center", padding: "60px 20px", color: CLAUDE_COLORS.textSecondary }}>
            <BulbOutlined style={{ fontSize: 48, marginBottom: 16, color: CLAUDE_COLORS.accentColor }} />
            <Text style={{ fontSize: 16, display: "block", marginBottom: 8, color: CLAUDE_COLORS.textPrimary }}>
              告诉我你想做什么类型的视频
            </Text>
            <Text style={{ fontSize: 13 }}>
              例如："我想做一个三亚旅游的视频"、"帮我写一个美食探店的脚本"
            </Text>
          </div>
        )}
        {scriptMessages.map((msg, idx) => {
          const isUser = msg.role === "user";
          const isLastAssistant = msg.role === "assistant" && idx === scriptMessages.length - 1;
          const isStreaming = isLastAssistant && scriptStreaming;
          return (
            <div
              key={idx}
              style={{
                marginBottom: 16,
                display: "flex",
                justifyContent: isUser ? "flex-end" : "flex-start",
              }}
            >
              <div style={{ maxWidth: "75%" }}>
                <div
                  style={{
                    padding: "10px 16px",
                    borderRadius: 12,
                    background: isUser ? CLAUDE_COLORS.accentColor : CLAUDE_COLORS.messageBg,
                    color: isUser ? "#fff" : CLAUDE_COLORS.textPrimary,
                    fontSize: 14,
                    lineHeight: 1.6,
                    wordBreak: "break-word",
                  }}
                >
                  {isUser ? (
                    <div style={{ whiteSpace: "pre-wrap" }}>{msg.content}</div>
                  ) : msg.content ? (
                    <ReactMarkdown content={msg.content} />
                  ) : isStreaming ? (
                    <span style={{ color: CLAUDE_COLORS.textSecondary }}>
                      <Spin size="small" style={{ marginRight: 8 }} />
                      生成中...
                    </span>
                  ) : null}
                </div>
                {!isUser && msg.content && !isStreaming && (
                  <div style={{ display: "flex", justifyContent: "flex-start", marginTop: 4 }}>
                    <Button
                      type="text"
                      size="small"
                      icon={<CopyOutlined style={{ fontSize: 12 }} />}
                      onClick={() => handleCopyScript(msg.content)}
                      style={{ fontSize: 12, color: CLAUDE_COLORS.textSecondary, padding: "2px 8px", height: "auto" }}
                    >
                      复制
                    </Button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
        <div ref={scriptMessagesEndRef} />
      </div>

      <div style={{ padding: "12px 16px 16px", borderTop: `1px solid ${CLAUDE_COLORS.sidebarBorder}` }}>
        <TextArea
          ref={scriptInputRef}
          value={scriptInput}
          onChange={(e) => setScriptInput(e.target.value)}
          onKeyDown={handleScriptKeyDown}
          placeholder="描述你的视频需求..."
          autoSize={{ minRows: 2, maxRows: 4 }}
          disabled={scriptStreaming}
          style={{
            fontSize: 14,
            borderRadius: 12,
            border: `1px solid ${CLAUDE_COLORS.inputBorder}`,
            resize: "none",
            marginBottom: 8,
          }}
        />
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <Button
            type="primary"
            icon={<SendOutlined />}
            onClick={handleScriptSend}
            loading={scriptStreaming}
            disabled={!scriptInput.trim()}
            style={{
              borderRadius: 8,
              background: CLAUDE_COLORS.accentColor,
              border: "none",
            }}
          >
            发送
          </Button>
        </div>
      </div>
    </div>
  );

  const renderFrameTab = () => (
    <div style={{ maxWidth: 900, margin: "0 auto", padding: "16px", overflow: "auto", height: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
        <Text style={{ fontSize: 14, fontWeight: 500, color: CLAUDE_COLORS.textPrimary }}>
          生成类型
        </Text>
        <Select
          value={frameType}
          onChange={setFrameType}
          options={[
            { value: "first_frame", label: "首帧" },
            { value: "last_frame", label: "尾帧" },
            { value: "both", label: "首帧 + 尾帧" },
          ]}
          style={{ width: 140 }}
          size="small"
        />
        <Tag color="blue" icon={<RobotOutlined />}>
          qwen-image-2.0-pro
        </Tag>
      </div>

      <div style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
          <Text style={{ fontSize: 14, fontWeight: 500, color: CLAUDE_COLORS.textPrimary }}>
            画面描述
          </Text>
          <Tooltip title="使用 AI 智能优化你的提示词">
            <Button
              type="text"
              size="small"
              icon={<EditOutlined />}
              onClick={handleRewrite}
              loading={rewriting}
              style={{ fontSize: 12 }}
            >
              AI 优化提示词
            </Button>
          </Tooltip>
        </div>
        <TextArea
          value={framePrompt}
          onChange={(e) => setFramePrompt(e.target.value)}
          placeholder="描述你想要生成的画面，如：写实风格，一只小黑猫好奇地仰望天空，镜头从平视角度逐渐升高..."
          autoSize={{ minRows: 3, maxRows: 6 }}
          disabled={frameGenerating}
          style={{
            fontSize: 14,
            borderRadius: 12,
            border: `1px solid ${CLAUDE_COLORS.inputBorder}`,
            resize: "none",
          }}
        />
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, marginBottom: 24 }}>
        <div style={{ minWidth: 140 }}>
          <Text style={{ fontSize: 13, color: CLAUDE_COLORS.textSecondary, display: "block", marginBottom: 4 }}>
            分辨率
          </Text>
          <Select
            value={frameSize}
            onChange={setFrameSize}
            options={[
              { value: "1024*1024", label: "1024×1024" },
              { value: "720*1280", label: "720×1280" },
              { value: "1280*720", label: "1280×720" },
            ]}
            style={{ width: 140 }}
            size="small"
            disabled={frameGenerating}
          />
        </div>
        <div style={{ minWidth: 100 }}>
          <Text style={{ fontSize: 13, color: CLAUDE_COLORS.textSecondary, display: "block", marginBottom: 4 }}>
            智能改写
          </Text>
          <Switch checked={framePromptExtend} onChange={setFramePromptExtend} disabled={frameGenerating} />
        </div>
        <div style={{ minWidth: 100 }}>
          <Text style={{ fontSize: 13, color: CLAUDE_COLORS.textSecondary, display: "block", marginBottom: 4 }}>
            水印
          </Text>
          <Switch checked={frameWatermark} onChange={setFrameWatermark} disabled={frameGenerating} />
        </div>
      </div>

      <Button
        type="primary"
        icon={frameGenerating ? undefined : <SendOutlined />}
        onClick={handleFrameGenerate}
        loading={frameGenerating}
        style={{
          borderRadius: 12,
          height: 44,
          padding: "0 32px",
          fontSize: 15,
          fontWeight: 500,
          background: CLAUDE_COLORS.accentColor,
          border: "none",
          boxShadow: "none",
          marginBottom: 24,
        }}
      >
        {frameGenerating ? "生成中..." : "生成图片"}
      </Button>

      {frameGenerating && (
        <div style={{ textAlign: "center", padding: 32, background: CLAUDE_COLORS.messageBg, borderRadius: 12 }}>
          <Spin size="large" />
          <Text style={{ display: "block", marginTop: 16, fontSize: 15, color: CLAUDE_COLORS.textPrimary }}>
            图片生成中...
          </Text>
        </div>
      )}

      {frameImages.length > 0 && (
        <div style={{ marginTop: 24 }}>
          <Text style={{ fontSize: 15, fontWeight: 500, color: CLAUDE_COLORS.textPrimary, display: "block", marginBottom: 16 }}>
            生成结果
          </Text>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
            {frameImages.map((img, idx) => (
              <div key={idx} style={{ position: "relative", width: 256 }}>
                <img
                  src={img}
                  alt={`生成结果 ${idx + 1}`}
                  style={{ width: "100%", borderRadius: 12, border: `1px solid ${CLAUDE_COLORS.inputBorder}` }}
                />
                <Button
                  type="primary"
                  size="small"
                  icon={<DownloadOutlined />}
                  onClick={() => downloadImage(img, idx)}
                  style={{
                    position: "absolute",
                    bottom: 8,
                    right: 8,
                    borderRadius: 6,
                    background: "rgba(0,0,0,0.6)",
                    border: "none",
                  }}
                >
                  下载
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const renderVideoTab = () => {
    const videoSubTabs = [
      {
        key: "first-frame",
        label: (
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <PictureOutlined />
            首帧生视频
          </span>
        ),
      },
      {
        key: "first-last-frame",
        label: (
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <SwapOutlined />
            首尾帧生视频
          </span>
        ),
      },
      {
        key: "video-continue",
        label: (
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <PlayCircleOutlined />
            视频续写
          </span>
        ),
      },
    ];

    const renderMediaInput = () => {
      switch (videoTab) {
        case "first-frame":
          return (
            <div style={{ marginBottom: 24 }}>
              <div style={{ display: "flex", alignItems: "center", marginBottom: 8 }}>
                <Text style={{ fontSize: 14, fontWeight: 500, color: CLAUDE_COLORS.textPrimary }}>
                  首帧图片
                </Text>
                <Text style={{ fontSize: 12, color: "#ff4d4f", marginLeft: 4 }}>*</Text>
              </div>

              {firstFrame ? (
                <div style={{ position: "relative", width: 200, marginBottom: 12 }}>
                  <img
                    src={firstFrame}
                    alt="首帧"
                    style={{ width: "100%", height: 120, objectFit: "cover", borderRadius: 8, border: `2px solid ${CLAUDE_COLORS.accentColor}` }}
                  />
                  <Button
                    type="text"
                    danger
                    size="small"
                    icon={<DeleteOutlined />}
                    onClick={() => setFirstFrame("")}
                    style={{ position: "absolute", top: 4, right: 4, background: "rgba(255,255,255,0.9)", borderRadius: 4 }}
                  />
                </div>
              ) : (
                <div
                  style={{
                    borderRadius: 12,
                    border: `2px dashed ${CLAUDE_COLORS.accentColor}`,
                    background: CLAUDE_COLORS.messageBg,
                    padding: "24px",
                    cursor: "pointer",
                    textAlign: "center",
                    marginBottom: 12,
                  }}
                  onClick={() => {
                    const input = document.createElement("input");
                    input.type = "file";
                    input.accept = "image/jpeg,image/jpg,image/png,image/bmp,image/webp";
                    input.onchange = (e: any) => {
                      const file = e.target.files?.[0];
                      if (file) handleImageToBase64(file, setFirstFrame);
                    };
                    input.click();
                  }}
                >
                  <InboxOutlined style={{ fontSize: 32, color: CLAUDE_COLORS.accentColor }} />
                  <p style={{ fontSize: 13, color: CLAUDE_COLORS.textPrimary, margin: "8px 0 0" }}>
                    点击或拖拽图片到此处上传
                  </p>
                  <p style={{ fontSize: 11, color: CLAUDE_COLORS.textSecondary, margin: "4px 0 0" }}>
                    支持 JPG、PNG、BMP、WEBP，大小不超过 20MB
                  </p>
                </div>
              )}

              <Text style={{ fontSize: 12, color: CLAUDE_COLORS.textSecondary, display: "block", marginBottom: 4 }}>
                或输入图片URL
              </Text>
              <Input
                value={firstFrameUrl}
                onChange={(e) => { setFirstFrameUrl(e.target.value); if (e.target.value) setFirstFrame(""); }}
                placeholder="https://example.com/image.png"
                prefix={<LinkOutlined style={{ color: CLAUDE_COLORS.textSecondary }} />}
                disabled={videoGenerating || !!firstFrame}
                style={{ borderRadius: 8, border: `1px solid ${CLAUDE_COLORS.inputBorder}` }}
              />

              <div style={{ marginTop: 16 }}>
                <Text style={{ fontSize: 14, fontWeight: 500, color: CLAUDE_COLORS.textPrimary, display: "block", marginBottom: 8 }}>
                  驱动音频（可选）
                </Text>
                <Input
                  value={drivingAudioUrl}
                  onChange={(e) => setDrivingAudioUrl(e.target.value)}
                  placeholder="https://example.com/audio.mp3（支持 wav、mp3）"
                  prefix={<AudioOutlined style={{ color: CLAUDE_COLORS.textSecondary }} />}
                  disabled={videoGenerating}
                  style={{ borderRadius: 8, border: `1px solid ${CLAUDE_COLORS.inputBorder}` }}
                />
                <Text style={{ fontSize: 11, color: CLAUDE_COLORS.textSecondary, marginTop: 4, display: "block" }}>
                  不提供音频时，模型将自动生成匹配的背景音乐
                </Text>
              </div>
            </div>
          );

        case "first-last-frame":
          return (
            <div style={{ marginBottom: 24 }}>
              <div style={{ display: "flex", gap: 24, marginBottom: 16 }}>
                <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", marginBottom: 4 }}>
                    <Text style={{ fontSize: 14, fontWeight: 500, color: CLAUDE_COLORS.textPrimary }}>
                      首帧
                    </Text>
                    <Text style={{ fontSize: 12, color: "#ff4d4f", marginLeft: 4 }}>*</Text>
                  </div>
                  {firstFrame ? (
                    <div style={{ position: "relative", width: "100%" }}>
                      <img
                        src={firstFrame}
                        alt="首帧"
                        style={{ width: "100%", height: 120, objectFit: "cover", borderRadius: 8, border: `2px solid ${CLAUDE_COLORS.accentColor}` }}
                      />
                      <Button
                        type="text"
                        danger
                        size="small"
                        icon={<DeleteOutlined />}
                        onClick={() => setFirstFrame("")}
                        style={{ position: "absolute", top: 4, right: 4, background: "rgba(255,255,255,0.9)", borderRadius: 4 }}
                      />
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <div
                        style={{
                          borderRadius: 12,
                          border: `2px dashed ${CLAUDE_COLORS.accentColor}`,
                          background: CLAUDE_COLORS.messageBg,
                          padding: "24px 16px",
                          cursor: "pointer",
                          textAlign: "center",
                        }}
                        onClick={() => {
                          const input = document.createElement("input");
                          input.type = "file";
                          input.accept = "image/jpeg,image/jpg,image/png,image/bmp,image/webp";
                          input.onchange = (e: any) => {
                            const file = e.target.files?.[0];
                            if (file) handleImageToBase64(file, setFirstFrame);
                          };
                          input.click();
                        }}
                      >
                        <InboxOutlined style={{ fontSize: 24, color: CLAUDE_COLORS.accentColor }} />
                        <p style={{ fontSize: 12, color: CLAUDE_COLORS.textPrimary, margin: "8px 0 0" }}>上传首帧</p>
                      </div>
                      <Input
                        value={firstFrameUrl}
                        onChange={(e) => { setFirstFrameUrl(e.target.value); if (e.target.value) setFirstFrame(""); }}
                        placeholder="或输入URL"
                        prefix={<LinkOutlined style={{ color: CLAUDE_COLORS.textSecondary, fontSize: 12 }} />}
                        disabled={videoGenerating || !!firstFrame}
                        size="small"
                        style={{ borderRadius: 6 }}
                      />
                    </div>
                  )}
                </div>

                <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", marginBottom: 4 }}>
                    <Text style={{ fontSize: 14, fontWeight: 500, color: CLAUDE_COLORS.textPrimary }}>
                      尾帧
                    </Text>
                    <Text style={{ fontSize: 12, color: "#ff4d4f", marginLeft: 4 }}>*</Text>
                  </div>
                  {lastFrame ? (
                    <div style={{ position: "relative", width: "100%" }}>
                      <img
                        src={lastFrame}
                        alt="尾帧"
                        style={{ width: "100%", height: 120, objectFit: "cover", borderRadius: 8, border: `2px solid ${CLAUDE_COLORS.accentColor}` }}
                      />
                      <Button
                        type="text"
                        danger
                        size="small"
                        icon={<DeleteOutlined />}
                        onClick={() => setLastFrame("")}
                        style={{ position: "absolute", top: 4, right: 4, background: "rgba(255,255,255,0.9)", borderRadius: 4 }}
                      />
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <div
                        style={{
                          borderRadius: 12,
                          border: `2px dashed ${CLAUDE_COLORS.accentColor}`,
                          background: CLAUDE_COLORS.messageBg,
                          padding: "24px 16px",
                          cursor: "pointer",
                          textAlign: "center",
                        }}
                        onClick={() => {
                          const input = document.createElement("input");
                          input.type = "file";
                          input.accept = "image/jpeg,image/jpg,image/png,image/bmp,image/webp";
                          input.onchange = (e: any) => {
                            const file = e.target.files?.[0];
                            if (file) handleImageToBase64(file, setLastFrame);
                          };
                          input.click();
                        }}
                      >
                        <InboxOutlined style={{ fontSize: 24, color: CLAUDE_COLORS.accentColor }} />
                        <p style={{ fontSize: 12, color: CLAUDE_COLORS.textPrimary, margin: "8px 0 0" }}>上传尾帧</p>
                      </div>
                      <Input
                        value={lastFrameUrl}
                        onChange={(e) => { setLastFrameUrl(e.target.value); if (e.target.value) setLastFrame(""); }}
                        placeholder="或输入URL"
                        prefix={<LinkOutlined style={{ color: CLAUDE_COLORS.textSecondary, fontSize: 12 }} />}
                        disabled={videoGenerating || !!lastFrame}
                        size="small"
                        style={{ borderRadius: 6 }}
                      />
                    </div>
                  )}
                </div>
              </div>

              <div style={{ marginTop: 12 }}>
                <Text style={{ fontSize: 14, fontWeight: 500, color: CLAUDE_COLORS.textPrimary, display: "block", marginBottom: 8 }}>
                  驱动音频（可选）
                </Text>
                <Input
                  value={drivingAudioUrl}
                  onChange={(e) => setDrivingAudioUrl(e.target.value)}
                  placeholder="https://example.com/audio.mp3"
                  prefix={<AudioOutlined style={{ color: CLAUDE_COLORS.textSecondary }} />}
                  disabled={videoGenerating}
                  style={{ borderRadius: 8, border: `1px solid ${CLAUDE_COLORS.inputBorder}` }}
                />
              </div>
            </div>
          );

        case "video-continue":
          return (
            <div style={{ marginBottom: 24 }}>
              <div style={{ display: "flex", alignItems: "center", marginBottom: 8 }}>
                <Text style={{ fontSize: 14, fontWeight: 500, color: CLAUDE_COLORS.textPrimary }}>
                  首段视频
                </Text>
                <Text style={{ fontSize: 12, color: "#ff4d4f", marginLeft: 4 }}>*</Text>
              </div>
              <Input
                value={firstClipUrl}
                onChange={(e) => setFirstClipUrl(e.target.value)}
                placeholder="https://example.com/input-video.mp4（支持 mp4 等格式，大小不超过 100MB）"
                prefix={<PlayCircleOutlined style={{ color: CLAUDE_COLORS.textSecondary }} />}
                disabled={videoGenerating}
                style={{ borderRadius: 8, border: `1px solid ${CLAUDE_COLORS.inputBorder}` }}
              />

              <div style={{ marginTop: 16 }}>
                <Text style={{ fontSize: 14, fontWeight: 500, color: CLAUDE_COLORS.textPrimary, display: "block", marginBottom: 8 }}>
                  尾帧图片（可选）
                </Text>
                {lastFrame ? (
                  <div style={{ position: "relative", width: 200, marginBottom: 12 }}>
                    <img
                      src={lastFrame}
                      alt="尾帧"
                      style={{ width: "100%", height: 120, objectFit: "cover", borderRadius: 8, border: `2px solid ${CLAUDE_COLORS.accentColor}` }}
                    />
                    <Button
                      type="text"
                      danger
                      size="small"
                      icon={<DeleteOutlined />}
                      onClick={() => setLastFrame("")}
                      style={{ position: "absolute", top: 4, right: 4, background: "rgba(255,255,255,0.9)", borderRadius: 4 }}
                    />
                  </div>
                ) : (
                  <>
                    <div
                      style={{
                        borderRadius: 12,
                        border: `2px dashed ${CLAUDE_COLORS.accentColor}`,
                        background: CLAUDE_COLORS.messageBg,
                        padding: "24px",
                        cursor: "pointer",
                        textAlign: "center",
                        marginBottom: 12,
                      }}
                      onClick={() => {
                        const input = document.createElement("input");
                        input.type = "file";
                        input.accept = "image/jpeg,image/jpg,image/png,image/bmp,image/webp";
                        input.onchange = (e: any) => {
                          const file = e.target.files?.[0];
                          if (file) handleImageToBase64(file, setLastFrame);
                        };
                        input.click();
                      }}
                    >
                      <InboxOutlined style={{ fontSize: 32, color: CLAUDE_COLORS.accentColor }} />
                      <p style={{ fontSize: 13, color: CLAUDE_COLORS.textPrimary, margin: "8px 0 0" }}>点击或拖拽图片到此处上传</p>
                      <p style={{ fontSize: 11, color: CLAUDE_COLORS.textSecondary, margin: "4px 0 0" }}>支持 JPG、PNG、BMP、WEBP</p>
                    </div>
                    <Input
                      value={lastFrameUrl}
                      onChange={(e) => { setLastFrameUrl(e.target.value); if (e.target.value) setLastFrame(""); }}
                      placeholder="或输入尾帧图片URL"
                      prefix={<LinkOutlined style={{ color: CLAUDE_COLORS.textSecondary, fontSize: 12 }} />}
                      disabled={videoGenerating || !!lastFrame}
                      size="small"
                      style={{ borderRadius: 6 }}
                    />
                  </>
                )}
              </div>
            </div>
          );

        default:
          return null;
      }
    };

    return (
      <div style={{ maxWidth: 900, margin: "0 auto", padding: "16px", overflow: "auto", height: "100%" }}>
        <Tabs
          activeKey={videoTab}
          onChange={(key) => {
            setVideoTab(key);
            resetVideoMedia();
          }}
          items={videoSubTabs}
          style={{ marginBottom: 8 }}
        />

        {renderMediaInput()}

        <div style={{ marginBottom: 24 }}>
          <Text style={{ fontSize: 14, fontWeight: 500, color: CLAUDE_COLORS.textPrimary, display: "block", marginBottom: 8 }}>
            提示词
          </Text>
          <TextArea
            value={videoPrompt}
            onChange={(e) => setVideoPrompt(e.target.value)}
            onKeyDown={handleVideoKeyDown}
            placeholder="描述你希望生成的视频内容..."
            autoSize={{ minRows: 3, maxRows: 8 }}
            disabled={videoGenerating}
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
          <div style={{ minWidth: 140 }}>
            <Text style={{ fontSize: 13, color: CLAUDE_COLORS.textSecondary, display: "block", marginBottom: 4 }}>
              分辨率
            </Text>
            <Select
              value={videoResolution}
              onChange={setVideoResolution}
              options={[
                { value: "720P", label: "720P" },
                { value: "1080P", label: "1080P" },
              ]}
              style={{ width: 120 }}
              size="small"
              disabled={videoGenerating}
            />
          </div>
          <div style={{ minWidth: 140 }}>
            <Text style={{ fontSize: 13, color: CLAUDE_COLORS.textSecondary, display: "block", marginBottom: 4 }}>
              视频时长（秒）
            </Text>
            <Slider
              min={2}
              max={15}
              value={videoDuration}
              onChange={setVideoDuration}
              style={{ width: 140, marginBottom: 0 }}
              disabled={videoGenerating}
              marks={{ 2: "2s", 5: "5s", 10: "10s", 15: "15s" }}
            />
          </div>
          <div style={{ minWidth: 100 }}>
            <Text style={{ fontSize: 13, color: CLAUDE_COLORS.textSecondary, display: "block", marginBottom: 4 }}>
              智能改写
            </Text>
            <Switch checked={videoPromptExtend} onChange={setVideoPromptExtend} disabled={videoGenerating} />
          </div>
          <div style={{ minWidth: 100 }}>
            <Text style={{ fontSize: 13, color: CLAUDE_COLORS.textSecondary, display: "block", marginBottom: 4 }}>
              水印
            </Text>
            <Switch checked={videoWatermark} onChange={setVideoWatermark} disabled={videoGenerating} />
          </div>
        </div>

        <div style={{ marginBottom: 20 }}>
          <Text style={{ fontSize: 13, color: CLAUDE_COLORS.textSecondary, display: "block", marginBottom: 4 }}>
            反向提示词（可选）
          </Text>
          <Input
            value={videoNegativePrompt}
            onChange={(e) => setVideoNegativePrompt(e.target.value)}
            placeholder="不希望出现的内容，如：低画质、模糊、畸形..."
            disabled={videoGenerating}
            style={{
              borderRadius: 8,
              border: `1px solid ${CLAUDE_COLORS.inputBorder}`,
            }}
          />
        </div>

        <div style={{ marginBottom: 20 }}>
          <Text style={{ fontSize: 13, color: CLAUDE_COLORS.textSecondary, display: "block", marginBottom: 4 }}>
            随机种子（可选）
          </Text>
          <Input
            type="number"
            value={videoSeed}
            onChange={(e) => setVideoSeed(e.target.value ? Number(e.target.value) : undefined)}
            placeholder="留空则自动生成"
            disabled={videoGenerating}
            style={{
              borderRadius: 8,
              border: `1px solid ${CLAUDE_COLORS.inputBorder}`,
              width: 200,
            }}
          />
        </div>

        <Button
          type="primary"
          icon={videoGenerating ? undefined : <SendOutlined />}
          onClick={handleVideoGenerate}
          loading={videoGenerating}
          style={{
            borderRadius: 12,
            height: 44,
            padding: "0 32px",
            fontSize: 15,
            fontWeight: 500,
            background: CLAUDE_COLORS.accentColor,
            border: "none",
            boxShadow: "none",
          }}
        >
          {videoGenerating ? "生成中，请耐心等待（约1-5分钟）..." : "生成视频"}
        </Button>

        {videoGenerating && (
          <div style={{ marginTop: 24, textAlign: "center", padding: 32, background: CLAUDE_COLORS.messageBg, borderRadius: 12 }}>
            <Spin size="large" />
            <Text style={{ display: "block", marginTop: 16, fontSize: 15, color: CLAUDE_COLORS.textPrimary }}>
              {videoTaskStatus === "PENDING" ? "任务已提交，等待处理..." :
               videoTaskStatus === "RUNNING" ? "视频生成中..." :
               "视频生成中..."}
            </Text>
            <Text style={{ display: "block", marginTop: 4, fontSize: 13, color: CLAUDE_COLORS.textSecondary }}>
              视频生成通常需要 1-5 分钟，请耐心等待。刷新页面不会丢失进度。
            </Text>
          </div>
        )}

        {videoUrl && (
          <div style={{ marginTop: 32 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
              <Text style={{ fontSize: 15, fontWeight: 500, color: CLAUDE_COLORS.textPrimary }}>
                生成结果
              </Text>
              <Button
                type="text"
                icon={<ReloadOutlined />}
                onClick={() => { setVideoUrl(""); setVideoTaskId(""); }}
                style={{ fontSize: 13 }}
              >
                重新生成
              </Button>
            </div>
            <div
              style={{
                borderRadius: 12,
                overflow: "hidden",
                border: `1px solid ${CLAUDE_COLORS.inputBorder}`,
                background: "#000",
                maxWidth: 640,
              }}
            >
              <video
                src={videoUrl}
                controls
                autoPlay
                loop
                style={{ width: "100%", display: "block" }}
                onError={() => message.warning("视频加载失败，链接可能已过期")}
              />
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 12 }}>
              <Text style={{ fontSize: 12, color: CLAUDE_COLORS.textSecondary }}>
                视频链接有效期 24 小时，请及时下载保存
                {videoTaskId && <span> · 任务ID: {videoTaskId.slice(0, 8)}...</span>}
              </Text>
              <Button
                type="primary"
                icon={<DownloadOutlined />}
                onClick={downloadVideo}
                style={{
                  borderRadius: 8,
                  background: CLAUDE_COLORS.accentColor,
                  border: "none",
                }}
              >
                下载视频
              </Button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <Layout style={{ height: "100vh", background: CLAUDE_COLORS.mainBg, position: "relative" }}>
      <Content style={{ height: "100vh", overflow: "hidden", display: "flex", flexDirection: "column" }}>
        <div style={{ borderBottom: `1px solid ${CLAUDE_COLORS.sidebarBorder}`, padding: "12px 16px", display: "flex", alignItems: "center", gap: 12, background: CLAUDE_COLORS.mainBg }}>
          <Button
            type="text"
            icon={<ArrowLeftOutlined style={{ fontSize: 16 }} />}
            onClick={() => navigate("/chat")}
            style={{ padding: 4 }}
          />
          <Title level={5} style={{ margin: 0, fontSize: 16, fontWeight: 600, color: CLAUDE_COLORS.textPrimary }}>
            视频生成
          </Title>
        </div>

        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={mainTabs}
          style={{ padding: "0 16px", borderBottom: `1px solid ${CLAUDE_COLORS.sidebarBorder}` }}
        />

        <div style={{ flex: 1, overflow: "hidden" }}>
          {activeTab === "script" && renderScriptTab()}
          {activeTab === "frame" && renderFrameTab()}
          {activeTab === "video" && renderVideoTab()}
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
                defaultActiveKey="script"
                size="small"
                items={[
                  {
                    key: "script",
                    label: `脚本 (${scriptHistory.length})`,
                    children: (
                      <div>
                        {scriptHistory.length === 0 ? (
                          <div style={{ textAlign: "center", padding: "40px 0", color: CLAUDE_COLORS.textSecondary }}>
                            <HistoryOutlined style={{ fontSize: 32, marginBottom: 8, display: "block" }} />
                            <Text>暂无脚本历史记录</Text>
                          </div>
                        ) : (
                          scriptHistory.map((item) => (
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
                              onClick={() => loadScriptHistory(item)}
                            >
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                                <Tag color="blue" style={{ margin: 0 }}>
                                  {VIDEO_TYPES.find((t) => t.value === item.video_type)?.label || item.video_type}
                                </Tag>
                                <div style={{ display: "flex", gap: 4 }}>
                                  <Button
                                    type="text"
                                    size="small"
                                    icon={<DeleteOutlined style={{ fontSize: 12 }} />}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      deleteScriptHistory(item.id);
                                    }}
                                    style={{ fontSize: 12, padding: "2px 4px", height: "auto" }}
                                  />
                                </div>
                              </div>
                              <Text style={{ fontSize: 13, color: CLAUDE_COLORS.textPrimary, display: "block", marginBottom: 4 }}>
                                {item.messages[0]?.content?.slice(0, 50)}...
                              </Text>
                              <Text style={{ fontSize: 11, color: CLAUDE_COLORS.textSecondary }}>
                                {item.messages.length} 条消息 · {formatTime(item.created_at)}
                              </Text>
                            </div>
                          ))
                        )}
                      </div>
                    ),
                  },
                  {
                    key: "frame",
                    label: `首尾帧 (${frameHistory.length})`,
                    children: (
                      <div>
                        {frameHistory.length === 0 ? (
                          <div style={{ textAlign: "center", padding: "40px 0", color: CLAUDE_COLORS.textSecondary }}>
                            <HistoryOutlined style={{ fontSize: 32, marginBottom: 8, display: "block" }} />
                            <Text>暂无首尾帧历史记录</Text>
                          </div>
                        ) : (
                          frameHistory.map((item) => (
                            <div
                              key={item.id}
                              style={{
                                padding: 12,
                                marginBottom: 8,
                                borderRadius: 8,
                                border: `1px solid ${CLAUDE_COLORS.sidebarBorder}`,
                                background: CLAUDE_COLORS.messageBg,
                              }}
                            >
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                                <Tag color="green" style={{ margin: 0 }}>
                                  {item.frame_type === "first_frame" ? "首帧" : item.frame_type === "last_frame" ? "尾帧" : "首尾帧"}
                                </Tag>
                                <Button
                                  type="text"
                                  size="small"
                                  icon={<DeleteOutlined style={{ fontSize: 12 }} />}
                                  onClick={() => deleteFrameHistory(item.id)}
                                  style={{ fontSize: 12, padding: "2px 4px", height: "auto" }}
                                />
                              </div>
                              <Text style={{ fontSize: 13, color: CLAUDE_COLORS.textPrimary, display: "block", marginBottom: 8 }}>
                                {item.prompt.slice(0, 60)}...
                              </Text>
                              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                                {item.images.map((img, idx) => (
                                  <img
                                    key={idx}
                                    src={img}
                                    alt={`frame-${idx}`}
                                    style={{
                                      width: 80,
                                      height: 80,
                                      objectFit: "cover",
                                      borderRadius: 6,
                                      cursor: "pointer",
                                    }}
                                    onClick={() => window.open(img, "_blank")}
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
                    key: "video",
                    label: `视频 (${videoHistory.length})`,
                    children: (
                      <div>
                        {videoHistory.length === 0 ? (
                          <div style={{ textAlign: "center", padding: "40px 0", color: CLAUDE_COLORS.textSecondary }}>
                            <HistoryOutlined style={{ fontSize: 32, marginBottom: 8, display: "block" }} />
                            <Text>暂无视频历史记录</Text>
                          </div>
                        ) : (
                          videoHistory.map((item) => (
                            <div
                              key={item.id}
                              style={{
                                padding: 12,
                                marginBottom: 8,
                                borderRadius: 8,
                                border: `1px solid ${CLAUDE_COLORS.sidebarBorder}`,
                                background: CLAUDE_COLORS.messageBg,
                              }}
                            >
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                                <Tag color="purple" style={{ margin: 0 }}>
                                  {item.resolution} · {item.duration}s
                                </Tag>
                                <Button
                                  type="text"
                                  size="small"
                                  icon={<DeleteOutlined style={{ fontSize: 12 }} />}
                                  onClick={() => deleteVideoHistory(item.id)}
                                  style={{ fontSize: 12, padding: "2px 4px", height: "auto" }}
                                />
                              </div>
                              <Text style={{ fontSize: 13, color: CLAUDE_COLORS.textPrimary, display: "block", marginBottom: 8 }}>
                                {item.prompt.slice(0, 60)}...
                              </Text>
                              <video
                                src={item.video_url}
                                controls
                                style={{
                                  width: "100%",
                                  borderRadius: 6,
                                  background: "#000",
                                }}
                              />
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

export default VideoGenerationPage;
