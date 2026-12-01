export const RECORD_FIELDS = {
  reading: [
    { name: 'scene', label: '가장 기억에 남는 장면은 무엇인가요?', hint: '어떤 장면이었는지, 왜 기억에 남았는지 적어 보세요.' },
    { name: 'thoughts', label: '책을 읽고 어떤 생각이 들었나요?', hint: '' },
  ],
  reflection: [
    { name: 'similar', label: '나와 친구의 생각은 어떤 점이 비슷했나요?', hint: '' },
    { name: 'different', label: '나와 친구의 생각은 어떤 점이 달랐나요?', hint: '' },
    { name: 'after', label: '친구의 해석을 접한 후 어떤 생각이 들었나요?', hint: '새롭게 알게 된 점이나 달라진 생각, 여전히 이어가고 싶은 내 생각을 자유롭게 적어 보세요.' },
  ],
} as const;

export const RECORD_TEXT_LIMIT = 1200;
export type RecordKind = keyof typeof RECORD_FIELDS;
export type RecordAnswers = Partial<Record<(typeof RECORD_FIELDS)[RecordKind][number]['name'], string>>;

export interface ReadingRecord {
  id: string;
  kind: RecordKind;
  answers: RecordAnswers;
  rating?: number;
  characterName?: string;
  creatorNickname?: string;
  className?: string;
  createdAt: number;
  updatedAt: number;
}

export interface OwnReadingRecord extends ReadingRecord {
  bookId: string;
  sharedClassIds: string[];
  chatbotId?: string;
  classId?: string;
}

export interface SharedReadingRecord extends ReadingRecord {
  nickname: string;
}
