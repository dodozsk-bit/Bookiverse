import { ClassBookPage } from './pages/ClassBookPage';
import { SharedChatbotPage } from './pages/SharedChatbotPage';
import { createBrowserRouter, createRoutesFromElements, Navigate, Route, RouterProvider } from 'react-router-dom';
import { ProtectedRoute } from './components/Auth/ProtectedRoute';
import { TeacherRoute } from './components/Auth/TeacherRoute';
import { AppLayout } from './components/Layout/AppLayout';
import { AuthProvider } from './contexts/AuthContext';
import { ChatWithCharactersPage } from './pages/ChatWithCharactersPage';
import { ClassesPage } from './pages/ClassesPage';
import { CreateChatbotPage } from './pages/CreateChatbotPage';
import { HomePage } from './pages/HomePage';
import { LibraryPage } from './pages/LibraryPage';
import { LoginPage } from './pages/LoginPage';
import { SavedChatbotChatPage } from './pages/SavedChatbotChatPage';
import { MyPage } from './pages/MyPage';
import { NicknameSetupPage } from './pages/NicknameSetupPage';
import { TeacherChatbotDetailPage } from './pages/teacher/TeacherChatbotDetailPage';
import { TeacherChatbotsPage } from './pages/teacher/TeacherChatbotsPage';
import { TeacherDashboardPage } from './pages/teacher/TeacherDashboardPage';
import { TeacherRecordsPage } from './pages/teacher/TeacherRecordsPage';
import { TeacherStudentDetailPage } from './pages/teacher/TeacherStudentDetailPage';
import { TeacherStudentsPage } from './pages/teacher/TeacherStudentsPage';

const router = createBrowserRouter(createRoutesFromElements(
  <>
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
        path="teacher/classes/:classId/students/:studentUid"
        element={
          <TeacherRoute>
            <TeacherStudentDetailPage />
          </TeacherRoute>
        }
      />
      <Route
        path="teacher/students"
        element={
          <TeacherRoute>
            <TeacherStudentsPage />
          </TeacherRoute>
        }
      />
      <Route
        path="teacher/chatbots"
        element={
          <TeacherRoute>
            <TeacherChatbotsPage />
          </TeacherRoute>
        }
      />
      <Route
        path="teacher/chatbots/:classId/:chatbotId"
        element={
          <TeacherRoute>
            <TeacherChatbotDetailPage />
          </TeacherRoute>
        }
      />
      <Route
        path="teacher/records"
        element={
          <TeacherRoute>
            <TeacherRecordsPage />
          </TeacherRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Route>
  </>,
));

function App() {
  return <AuthProvider><RouterProvider router={router} /></AuthProvider>;
}

export default App;
