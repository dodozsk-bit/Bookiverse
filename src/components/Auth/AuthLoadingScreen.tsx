import { Loader2 } from 'lucide-react';
import { BookiverseLogo } from '../BookiverseLogo';
import './AuthLoadingScreen.css';

interface AuthLoadingScreenProps {
  message?: string;
}

export function AuthLoadingScreen({
  message = '로그인 상태와 서재 정보를 확인하고 있어요...',
}: AuthLoadingScreenProps) {
  return (
    <div className="auth-loading" role="status" aria-live="polite">
      <div className="auth-loading__card surface-card">
        <BookiverseLogo compact />
        <div className="auth-loading__spinner-row">
          <Loader2
            size={22}
            className="auth-loading__spinner"
            aria-hidden="true"
          />
          <p className="auth-loading__message">{message}</p>
        </div>
      </div>
    </div>
  );
}

