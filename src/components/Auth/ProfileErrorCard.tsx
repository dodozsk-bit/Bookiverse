import { AlertCircle, LogOut, RefreshCw } from 'lucide-react';

interface ProfileErrorCardProps {
  message: string;
  onRetry: () => void;
  onLogout: () => void;
}

export function ProfileErrorCard({
  message,
  onRetry,
  onLogout,
}: ProfileErrorCardProps) {
  return (
    <div className="auth-loading">
      <div
        className="auth-loading__card surface-card"
        style={{ maxWidth: '460px' }}
      >
        <AlertCircle
          size={32}
          style={{ color: '#9f3a38' }}
          aria-hidden="true"
        />
        <h2 className="section-heading">사용자 정보를 불러오지 못했어요</h2>
        <p
          style={{
            fontSize: '0.93rem',
            color: 'var(--color-text-secondary)',
            lineHeight: 1.6,
          }}
        >
          {message}
        </p>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary" onClick={onRetry}>
            <RefreshCw size={17} aria-hidden="true" />
            <span>다시 시도하기</span>
          </button>
          <button type="button" className="btn btn-secondary" onClick={onLogout}>
            <LogOut size={17} aria-hidden="true" />
            <span>로그아웃</span>
          </button>
        </div>
      </div>
    </div>
  );
}

