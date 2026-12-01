import { ClassBookPage } from './pages/ClassBookPage';
import { SharedChatbotPage } from './pages/SharedChatbotPage';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/Auth/ProtectedRoute';
import { TeacherRoute } from './components/Auth/TeacherRoute';
import { AppLayout } from './components/Layout/AppLayout';
import { AuthProvider } from './contexts/AuthContext';
import { ChatWithCharactersPage } from './pages/ChatWithCharactersPage';
import { ClassesPage } from './pages/ClassesPage';
import { CreateChatbotPage } from './pages/CreateChatbotPage';
import { HomePage } from './pages/HomePage';
import { HotSeatingPage } from './pages/HotSeatingPage';
import { LibraryPage } from './pages/LibraryPage';
import { LoginPage } from './pages/LoginPage';
import { SavedChatbotChatPage } from './pages/SavedChatbotChatPage';
import { MyPage } from './pages/MyPage';
import { NicknameSetupPage } from './pages/NicknameSetupPage';
import { TeacherDashboardPage } from './pages/teacher/TeacherDashboardPage';
import { TeacherManagementPage } from './pages/teacher/TeacherManagementPage';

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/onboarding" element={<NicknameSetupPage />} />

          <Route element={<AppLayout />}>
            <Route index element={<HomePage />} />
            <Route
              path="create"
              element={
                <ProtectedRoute>
                  <CreateChatbotPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="chat"
              element={
                <ProtectedRoute>
                  <ChatWithCharactersPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="chat/:chatbotId"
              element={
                <ProtectedRoute>
                  <SavedChatbotChatPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="library/:bookId?"
              element={
                <ProtectedRoute>
                  <LibraryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="hot-seating"
              element={
                <ProtectedRoute>
                  <HotSeatingPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="mypage"
              element={
                <ProtectedRoute>
                  <MyPage />
                </ProtectedRoute>
              }
            />

            <Route path="classes/:classId?" element={<ProtectedRoute><ClassesPage /></ProtectedRoute>} />

            <Route path="classes/:classId/books/:bookId" element={<ProtectedRoute><ClassBookPage /></ProtectedRoute>} />
            <Route path="teacher/classes/:classId/books/:bookId" element={<TeacherRoute><ClassBookPage /></TeacherRoute>} />
            <Route path="classes/:classId/chatbots/:chatbotId"
              element={<ProtectedRoute><SharedChatbotPage /></ProtectedRoute>} />
            <Route path="teacher/classes/:classId/chatbots/:chatbotId"
              element={<TeacherRoute><SharedChatbotPage /></TeacherRoute>} />

            {/* 교사 전용 라우트 */}
            <Route
              path="teacher"
              element={
                <TeacherRoute>
                  <TeacherDashboardPage />
                </TeacherRoute>
              }
            />
            <Route
              path="teacher/classes/:classId?"
              element={
                <TeacherRoute>
                  <ClassesPage />
                </TeacherRoute>
              }
            />
            <Route
              path="teacher/students"
              element={
                <TeacherRoute>
                  <TeacherManagementPage sectionKey="students" />
                </TeacherRoute>
              }
            />
            <Route
              path="teacher/chatbots"
              element={
                <TeacherRoute>
                  <TeacherManagementPage sectionKey="chatbots" />
                </TeacherRoute>
              }
            />
            <Route
              path="teacher/records"
              element={
                <TeacherRoute>
                  <TeacherManagementPage sectionKey="records" />
                </TeacherRoute>
              }
            />
            <Route
              path="teacher/hot-seating"
              element={
                <TeacherRoute>
                  <TeacherManagementPage sectionKey="hot-seating" />
                </TeacherRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
