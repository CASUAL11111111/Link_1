import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ConfigProvider } from "antd";
import zhCN from "antd/locale/zh_CN";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import ChatPage from "./pages/ChatPage";
import KnowledgeBasePage from "./pages/KnowledgeBasePage";
import ProfilePage from "./pages/ProfilePage";
import ImageGenerationPage from "./pages/ImageGenerationPage";
import VideoGenerationPage from "./pages/VideoGenerationPage";
import BigDataAgentPage from "./pages/BigDataAgentPage";

function App() {
  return (
    <ConfigProvider
      locale={zhCN}
      theme={{
        token: {
          colorPrimary: "#1a73e8",
          borderRadius: 8,
        },
      }}
    >
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/chat" element={<ChatPage />} />
          <Route path="/kb" element={<KnowledgeBasePage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/image-gen" element={<ImageGenerationPage />} />
          <Route path="/video-gen" element={<VideoGenerationPage />} />
          <Route path="/bigdata" element={<BigDataAgentPage />} />
          <Route path="/" element={<Navigate to="/chat" replace />} />
          <Route path="*" element={<Navigate to="/chat" replace />} />
        </Routes>
      </BrowserRouter>
    </ConfigProvider>
  );
}

export default App;
