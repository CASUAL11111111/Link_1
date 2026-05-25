import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Form, Input, Button, Card, message, Typography, Space } from "antd";
import { MailOutlined, LockOutlined, SafetyCertificateOutlined } from "@ant-design/icons";
import { useAuthStore } from "../stores/authStore";
import { sendCode } from "../api";

const { Title, Text } = Typography;

function LoginPage() {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [loginType, setLoginType] = useState<"password" | "code">("password");
  const [codeLoading, setCodeLoading] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const { login, loginByCode } = useAuthStore();
  const navigate = useNavigate();

  const handleSendCode = async () => {
    try {
      await form.validateFields(["email"]);
    } catch {
      return;
    }
    setCodeLoading(true);
    try {
      const data = await sendCode(form.getFieldValue("email"), "login");
      message.success(data.message || "验证码已发送");
      setCountdown(60);
      const timer = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch (err: any) {
      message.error(err.response?.data?.detail || "发送失败");
    } finally {
      setCodeLoading(false);
    }
  };

  const onFinish = async (values: any) => {
    setLoading(true);
    try {
      if (loginType === "password") {
        await login(values.email, values.password);
      } else {
        await loginByCode(values.email, values.code);
      }
      message.success("登录成功");
      navigate("/chat");
    } catch (err: any) {
      message.error(err.message || "登录失败");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#f0f2f5" }}>
      <Card style={{ width: 420, boxShadow: "0 4px 12px rgba(0,0,0,0.1)" }}>
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <Title level={2} style={{ color: "#1a73e8", marginBottom: 4 }}>Link</Title>
          <Text type="secondary">智能生活助手</Text>
        </div>

        <div style={{ textAlign: "center", marginBottom: 20 }}>
          <Space>
            <Button
              type={loginType === "password" ? "primary" : "default"}
              onClick={() => setLoginType("password")}
            >
              密码登录
            </Button>
            <Button
              type={loginType === "code" ? "primary" : "default"}
              onClick={() => setLoginType("code")}
            >
              验证码登录
            </Button>
          </Space>
        </div>

        <Form form={form} onFinish={onFinish} layout="vertical">
          <Form.Item
            name="email"
            rules={[
              { required: true, message: "请输入邮箱" },
              { type: "email", message: "请输入有效的邮箱地址" },
            ]}
          >
            <Input prefix={<MailOutlined />} placeholder="邮箱" size="large" />
          </Form.Item>

          {loginType === "password" ? (
            <Form.Item
              name="password"
              rules={[{ required: true, message: "请输入密码" }]}
            >
              <Input.Password prefix={<LockOutlined />} placeholder="密码" size="large" />
            </Form.Item>
          ) : (
            <Form.Item>
              <div style={{ display: "flex", gap: 8 }}>
                <Form.Item
                  name="code"
                  noStyle
                  rules={[{ required: true, message: "请输入验证码" }]}
                >
                  <Input prefix={<SafetyCertificateOutlined />} placeholder="验证码" size="large" style={{ flex: 1 }} />
                </Form.Item>
                <Button
                  size="large"
                  onClick={handleSendCode}
                  loading={codeLoading}
                  disabled={countdown > 0}
                >
                  {countdown > 0 ? `${countdown}s` : "发送"}
                </Button>
              </div>
            </Form.Item>
          )}

          <Form.Item>
            <Button type="primary" htmlType="submit" block size="large" loading={loading}>
              登录
            </Button>
          </Form.Item>
        </Form>

        <div style={{ textAlign: "center" }}>
          <Text>还没有账号？</Text>
          <Link to="/register">立即注册</Link>
        </div>
      </Card>
    </div>
  );
}

export default LoginPage;
