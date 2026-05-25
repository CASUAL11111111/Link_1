import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  Layout,
  Card,
  Button,
  Form,
  Input,
  message,
  Typography,
  Divider,
  Space,
  Modal,
} from "antd";
import { ArrowLeftOutlined, UserOutlined, MailOutlined } from "@ant-design/icons";
import { useAuthStore } from "../stores/authStore";
import { updateProfile, changePassword, sendCode } from "../api";

const { Content } = Layout;
const { Title, Text } = Typography;

function ProfilePage() {
  const navigate = useNavigate();
  const { user, isLoggedIn, checkAuth, logout, updateUser } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [pwdOpen, setPwdOpen] = useState(false);
  const [pwdLoading, setPwdLoading] = useState(false);
  const [codeLoading, setCodeLoading] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [form] = Form.useForm();
  const [pwdForm] = Form.useForm();

  useEffect(() => {
    checkAuth();
  }, []);

  useEffect(() => {
    if (isLoggedIn === false) {
      navigate("/login");
    }
  }, [isLoggedIn]);

  const handleUpdateNickname = async (values: { nickname: string }) => {
    setLoading(true);
    try {
      const data = await updateProfile({ nickname: values.nickname });
      updateUser(data);
      message.success("昵称更新成功");
    } catch {
      message.error("更新失败");
    } finally {
      setLoading(false);
    }
  };

  const handleSendPwdCode = async () => {
    setCodeLoading(true);
    try {
      const data = await sendCode(user?.email || "", "reset_password");
      message.success(data.message || "验证码已发送");
      setCountdown(60);
      const timer = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) { clearInterval(timer); return 0; }
          return prev - 1;
        });
      }, 1000);
    } catch {
      message.error("发送失败");
    } finally {
      setCodeLoading(false);
    }
  };

  const handleChangePassword = async (values: { code: string; new_password: string }) => {
    setPwdLoading(true);
    try {
      await changePassword(values.code, values.new_password);
      message.success("密码修改成功");
      setPwdOpen(false);
      pwdForm.resetFields();
    } catch (err: any) {
      message.error(err.response?.data?.detail || "修改失败");
    } finally {
      setPwdLoading(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <Layout style={{ minHeight: "100vh", background: "#f5f5f5" }}>
      <Content style={{ maxWidth: 600, margin: "0 auto", padding: "24px" }}>
        <Space style={{ marginBottom: 24 }}>
          <Link to="/chat">
            <Button type="text" icon={<ArrowLeftOutlined />}>返回对话</Button>
          </Link>
          <Title level={3} style={{ margin: 0 }}>个人中心</Title>
        </Space>

        <Card style={{ marginBottom: 16 }}>
          <div style={{ textAlign: "center", marginBottom: 24 }}>
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: "50%",
                background: "#1a73e8",
                color: "#fff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 24,
                margin: "0 auto 12px",
              }}
            >
              <UserOutlined />
            </div>
            <Title level={4}>{user?.nickname || "用户"}</Title>
            <Text type="secondary">
              <MailOutlined style={{ marginRight: 4 }} />
              {user?.email}
            </Text>
          </div>

          <Divider />

          <Form
            form={form}
            layout="vertical"
            initialValues={{ nickname: user?.nickname }}
            onFinish={handleUpdateNickname}
          >
            <Form.Item
              name="nickname"
              label="昵称"
              rules={[{ required: true, message: "请输入昵称" }]}
            >
              <Input placeholder="输入新昵称" />
            </Form.Item>
            <Form.Item>
              <Button type="primary" htmlType="submit" loading={loading}>
                保存昵称
              </Button>
            </Form.Item>
          </Form>

          <Divider />

          <Space direction="vertical" style={{ width: "100%" }}>
            <Button block onClick={() => setPwdOpen(true)}>
              修改密码
            </Button>
            <Button block danger onClick={handleLogout}>
              退出登录
            </Button>
          </Space>
        </Card>

        <Modal
          title="修改密码"
          open={pwdOpen}
          onCancel={() => setPwdOpen(false)}
          footer={null}
        >
          <Form form={pwdForm} onFinish={handleChangePassword} layout="vertical">
            <Form.Item
              name="code"
              label="验证码"
              rules={[{ required: true, message: "请输入验证码" }]}
            >
              <div style={{ display: "flex", gap: 8 }}>
                <Input placeholder="验证码" style={{ flex: 1 }} />
                <Button
                  onClick={handleSendPwdCode}
                  loading={codeLoading}
                  disabled={countdown > 0}
                >
                  {countdown > 0 ? `${countdown}s` : "发送"}
                </Button>
              </div>
            </Form.Item>
            <Form.Item
              name="new_password"
              label="新密码"
              rules={[
                { required: true, message: "请输入新密码" },
                { min: 6, message: "密码至少6位" },
              ]}
            >
              <Input.Password placeholder="新密码（至少6位）" />
            </Form.Item>
            <Form.Item>
              <Button type="primary" htmlType="submit" block loading={pwdLoading}>
                确认修改
              </Button>
            </Form.Item>
          </Form>
        </Modal>
      </Content>
    </Layout>
  );
}

export default ProfilePage;
