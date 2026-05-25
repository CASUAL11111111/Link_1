import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Form, Input, Button, Card, message, Typography } from "antd";
import { MailOutlined, LockOutlined, SafetyCertificateOutlined } from "@ant-design/icons";
import { useAuthStore } from "../stores/authStore";
import { sendCode } from "../api";

const { Title, Text } = Typography;

function RegisterPage() {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [codeLoading, setCodeLoading] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const { register } = useAuthStore();
  const navigate = useNavigate();

  const handleSendCode = async () => {
    try {
      await form.validateFields(["email"]);
    } catch {
      return;
    }
    setCodeLoading(true);
    try {
      const data = await sendCode(form.getFieldValue("email"), "register");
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
      await register(values.email, values.password, values.code);
      message.success("注册成功");
      navigate("/chat");
    } catch (err: any) {
      message.error(err.message || "注册失败");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#f0f2f5" }}>
      <Card style={{ width: 420, boxShadow: "0 4px 12px rgba(0,0,0,0.1)" }}>
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <Title level={2} style={{ color: "#1a73e8", marginBottom: 4 }}>Link</Title>
          <Text type="secondary">创建新账号</Text>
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

          <Form.Item
            name="password"
            rules={[
              { required: true, message: "请输入密码" },
              { min: 6, message: "密码至少6位" },
            ]}
          >
            <Input.Password prefix={<LockOutlined />} placeholder="密码（至少6位）" size="large" />
          </Form.Item>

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

          <Form.Item>
            <Button type="primary" htmlType="submit" block size="large" loading={loading}>
              注册
            </Button>
          </Form.Item>
        </Form>

        <div style={{ textAlign: "center" }}>
          <Text>已有账号？</Text>
          <Link to="/login">去登录</Link>
        </div>
      </Card>
    </div>
  );
}

export default RegisterPage;
