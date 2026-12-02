const dateTimeFormatter = new Intl.DateTimeFormat('ko-KR', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Seoul',
});

export function formatTeacherDateTime(ms: number | null | undefined): string {
  if (!ms || ms <= 0) return '기록 없음';
  return dateTimeFormatter.format(ms);
}

