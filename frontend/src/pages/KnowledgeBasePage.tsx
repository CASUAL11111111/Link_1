import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  Layout,
  Card,
  Button,
  Modal,
  Form,
  Input,
  Upload,
  message,
  Typography,
  Popconfirm,
  Space,
  Spin,
} from "antd";
import {
  PlusOutlined,
  DeleteOutlined,
  InboxOutlined,
  ArrowLeftOutlined,
  DatabaseOutlined,
  FileTextOutlined,
} from "@ant-design/icons";
import { useAuthStore } from "../stores/authStore";
import { getKnowledgeBases, createKnowledgeBase, deleteKnowledgeBase } from "../api";

const { Content } = Layout;
const { Title, Text } = Typography;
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

function KnowledgeBasePage() {
  const navigate = useNavigate();
  const { isLoggedIn, checkAuth } = useAuthStore();
  const [kbs, setKbs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [form] = Form.useForm();
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    checkAuth();
  }, []);

  useEffect(() => {
    if (isLoggedIn === false) {
      navigate("/login");
    } else if (isLoggedIn) {
      fetchKBs();
    }
  }, [isLoggedIn]);

  const fetchKBs = async () => {
    setLoading(true);
    try {
      const data = await getKnowledgeBases();
      setKbs(data);
    } catch {
      message.error("获取知识库列表失败");
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (values: any) => {
    setCreating(true);
    try {
      const formData = new FormData();
      formData.append("name", values.name);
      formData.append("collection_name", values.collection_name);
      formData.append("description", values.description || "");
      if (values.files?.fileList) {
        for (const file of values.files.fileList) {
          formData.append("files", file.originFileObj);
        }
      }
      await createKnowledgeBase(formData);
      message.success("知识库创建成功");
      setCreateOpen(false);
      form.resetFields();
      fetchKBs();
    } catch (err: any) {
      message.error(err.response?.data?.detail || "创建失败");
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteKnowledgeBase(id);
      message.success("已删除");
      fetchKBs();
    } catch {
      message.error("删除失败");
    }
  };

  return (
    <Layout style={{ minHeight: "100vh", background: CLAUDE_COLORS.mainBg }}>
      <Content style={{ maxWidth: 800, margin: "0 auto", padding: "24px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
          <Space>
            <Link to="/chat">
              <Button
                type="text"
                icon={<ArrowLeftOutlined />}
                style={{ color: CLAUDE_COLORS.textSecondary }}
              >
                返回对话
              </Button>
            </Link>
            <Title level={3} style={{ margin: 0, color: CLAUDE_COLORS.textPrimary, fontWeight: 500 }}>
              知识库管理
            </Title>
          </Space>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setCreateOpen(true)}
            style={{
              background: CLAUDE_COLORS.accentColor,
              border: "none",
              borderRadius: 12,
              height: 36,
              fontWeight: 500,
            }}
          >
            创建知识库
          </Button>
        </div>

        {loading ? (
          <div style={{ textAlign: "center", padding: 80 }}>
            <Spin size="large" />
          </div>
        ) : kbs.length === 0 ? (
          <Card
            style={{
              border: `1px solid ${CLAUDE_COLORS.inputBorder}`,
              borderRadius: 16,
              background: CLAUDE_COLORS.inputBg,
            }}
          >
            <div style={{ textAlign: "center", padding: 60 }}>
              <DatabaseOutlined style={{ fontSize: 48, color: "#d9d9d9" }} />
              <p style={{ marginTop: 16, color: CLAUDE_COLORS.textSecondary, fontSize: 15 }}>
                还没有知识库，点击上方按钮创建
              </p>
            </div>
          </Card>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {kbs.map((kb) => (
              <Card
                key={kb.id}
                style={{
                  border: `1px solid ${CLAUDE_COLORS.inputBorder}`,
                  borderRadius: 16,
                  background: CLAUDE_COLORS.inputBg,
                  transition: "box-shadow 0.2s",
                }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLElement).style.boxShadow = "0 2px 8px rgba(0,0,0,0.06)";
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLElement).style.boxShadow = "none";
                }}
                title={
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <DatabaseOutlined style={{ color: CLAUDE_COLORS.accentColor, fontSize: 18 }} />
                    <span style={{ fontSize: 16, fontWeight: 500, color: CLAUDE_COLORS.textPrimary }}>
                      {kb.name}
                    </span>
                  </div>
                }
                extra={
                  <Popconfirm
                    title="确定删除此知识库？"
                    onConfirm={() => handleDelete(kb.id)}
                  >
                    <Button
                      type="text"
                      danger
                      icon={<DeleteOutlined />}
                      style={{ fontSize: 15 }}
                    />
                  </Popconfirm>
                }
              >
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  <Text style={{ color: CLAUDE_COLORS.textSecondary, fontSize: 14 }}>
                    {kb.description || "暂无描述"}
                  </Text>
                  <div style={{ display: "flex", gap: 24 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <FileTextOutlined style={{ color: CLAUDE_COLORS.textSecondary, fontSize: 15 }} />
                      <Text style={{ fontSize: 14, color: CLAUDE_COLORS.textSecondary }}>
                        文件数量：{kb.file_count}
                      </Text>
                    </div>
                    <Text style={{ fontSize: 14, color: CLAUDE_COLORS.textSecondary }}>
                      Collection: {kb.collection_name}
                    </Text>
                  </div>
                  {kb.files && kb.files.length > 0 && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <Text style={{ fontSize: 13, fontWeight: 500, color: CLAUDE_COLORS.textPrimary }}>
                        已上传文件：
                      </Text>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                        {kb.files.map((file: any) => (
                          <div
                            key={file.id}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 6,
                              padding: "6px 12px",
                              background: CLAUDE_COLORS.messageBg,
                              borderRadius: 8,
                              fontSize: 13,
                            }}
                          >
                            <FileTextOutlined style={{ fontSize: 12, color: CLAUDE_COLORS.accentColor }} />
                            <Text style={{ fontSize: 13, color: CLAUDE_COLORS.textPrimary }}>
                              {file.filename}
                            </Text>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}

        <Modal
          title={
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <DatabaseOutlined style={{ color: CLAUDE_COLORS.accentColor }} />
              <span style={{ fontSize: 16, fontWeight: 500 }}>创建知识库</span>
            </div>
          }
          open={createOpen}
          onCancel={() => setCreateOpen(false)}
          footer={null}
          width={520}
        >
          <Form form={form} onFinish={handleCreate} layout="vertical" style={{ marginTop: 16 }}>
            <Form.Item
              name="name"
              label="知识库名称"
              rules={[{ required: true, message: "请输入知识库名称" }]}
            >
              <Input
                placeholder="例如：项目文档"
                style={{ borderRadius: 8 }}
              />
            </Form.Item>
            <Form.Item
              name="collection_name"
              label="Collection 名称"
              rules={[
                { required: true, message: "请输入 collection 名称" },
                { pattern: /^[a-zA-Z][a-zA-Z0-9_]*$/, message: "只允许字母、数字、下划线，以字母开头" },
              ]}
            >
              <Input
                placeholder="例如：my_docs"
                style={{ borderRadius: 8 }}
              />
            </Form.Item>
            <Form.Item name="description" label="描述">
              <Input.TextArea
                rows={2}
                placeholder="可选描述"
                style={{ borderRadius: 8 }}
              />
            </Form.Item>
            <Form.Item name="files" label="上传文件">
              <Dragger
                multiple
                accept=".pdf,.docx,.doc,.txt,.md,.markdown"
                beforeUpload={() => false}
                style={{ borderRadius: 12 }}
              >
                <p className="ant-upload-drag-icon">
                  <InboxOutlined style={{ fontSize: 32, color: CLAUDE_COLORS.accentColor }} />
                </p>
                <p style={{ fontSize: 14, color: CLAUDE_COLORS.textPrimary }}>
                  拖拽或点击选择文件上传
                </p>
                <p style={{ color: CLAUDE_COLORS.textSecondary, fontSize: 13 }}>
                  支持 PDF、Word、TXT、Markdown 格式
                </p>
              </Dragger>
            </Form.Item>
            <Form.Item style={{ marginBottom: 0 }}>
              <Button
                type="primary"
                htmlType="submit"
                block
                loading={creating}
                style={{
                  background: CLAUDE_COLORS.accentColor,
                  border: "none",
                  borderRadius: 12,
                  height: 40,
                  fontWeight: 500,
                  fontSize: 15,
                }}
              >
                创建
              </Button>
            </Form.Item>
          </Form>
        </Modal>
      </Content>
    </Layout>
  );
}

export default KnowledgeBasePage;
