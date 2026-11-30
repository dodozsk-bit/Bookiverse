import type { AvatarId } from '../types/bookiverse';

export interface AvatarOption {
  id: AvatarId;
  label: string;
  tone: 'sage' | 'beige' | 'lavender' | 'blue';
}

export const AVATAR_OPTIONS: AvatarOption[] = [
  { id: 'sprout', label: '새싹 독서가', tone: 'sage' },
  { id: 'book', label: '이야기 책', tone: 'beige' },
  { id: 'star', label: '별빛 탐험가', tone: 'lavender' },
  { id: 'owl', label: '서재 친구', tone: 'blue' },
];

