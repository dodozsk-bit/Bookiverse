function extractErrorCode(error: unknown): string | null {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code?: unknown }).code === 'string'
  ) {
    return (error as { code: string }).code;
  }
  return null;
}

export function getFirebaseAuthErrorMessage(error: unknown): string {
  const code = extractErrorCode(error);

  switch (code) {
    case 'auth/popup-blocked':
      return '브라우저에서 로그인 팝업이 차단되었습니다. 주소창의 팝업 차단 설정을 허용한 뒤 다시 시도해 주세요.';
    case 'auth/popup-closed-by-user':
      return 'Google 로그인 창을 닫아 로그인이 취소되었습니다. 계속하려면 다시 로그인해 주세요.';
    case 'auth/cancelled-popup-request':
      return '이전 로그인 요청이 취소되었습니다. 잠시 후 다시 시도해 주세요.';
    case 'auth/network-request-failed':
      return '인터넷 연결이 불안정하여 로그인하지 못했습니다. 네트워크 상태를 확인해 주세요.';
    case 'auth/too-many-requests':
      return '로그인 시도가 너무 많습니다. 잠시 기다린 후 다시 시도해 주세요.';
    case 'auth/user-disabled':
      return '현재 사용할 수 없는 계정입니다. 선생님이나 관리자에게 문의해 주세요.';
    case 'auth/unauthorized-domain':
      return '현재 접속한 주소에서는 Google 로그인이 허용되지 않았습니다. 승인된 도메인 설정을 확인해 주세요.';
    case 'auth/operation-not-allowed':
      return 'Google 로그인 기능이 아직 활성화되지 않았습니다.';
    case 'auth/account-exists-with-different-credential':
      return '다른 로그인 방식으로 등록된 계정입니다.';
    default:
      return '로그인하는 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.';
  }
}

export function getFirestoreErrorMessage(error: unknown): string {
  const code = extractErrorCode(error);

  switch (code) {
    case 'permission-denied':
      return '사용자 정보를 읽거나 저장할 권한이 없습니다. Firestore 보안 규칙이 적용되었는지 확인해 주세요.';
    case 'unavailable':
      return '데이터베이스 서버에 연결하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.';
    case 'unauthenticated':
      return '로그인이 만료되었습니다. 다시 로그인해 주세요.';
    default:
      if (error instanceof Error && error.message) {
        return error.message;
      }
      return '사용자 정보를 처리하는 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.';
  }
}

