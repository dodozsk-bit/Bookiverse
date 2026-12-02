import type { CharacterChatbotDraft } from './chatbot.ts';

export const CHARACTER_EMOJI_GROUPS: readonly { label: string; options: readonly (readonly [string, string])[] }[] = [
  { label: '사람', options: [['👧', '여자아이'], ['👦', '남자아이'], ['👩', '여성'], ['👨', '남성'], ['👵', '할머니'], ['👴', '할아버지'], ['🤴', '왕자'], ['👸', '공주'], ['🤥', '긴 코']] },
  { label: '동물', options: [['🦊', '여우'], ['🐺', '늑대'], ['🐔', '닭'], ['🦆', '오리'], ['🐷', '돼지'], ['🐰', '토끼'], ['🐱', '고양이'], ['🐶', '개'], ['🐻', '곰'], ['🦁', '사자'], ['🐭', '쥐'], ['🐸', '개구리'], ['🐢', '거북이'], ['🦉', '부엉이'], ['🐴', '말'], ['🐝', '꿀벌']] },
  { label: '상상 속 인물', options: [['🧙', '마법사'], ['🧚', '요정'], ['🧜', '인어'], ['🐉', '용'], ['🦄', '유니콘'], ['🤖', '로봇'], ['👻', '유령']] },
  { label: '식물과 사물', options: [['🌹', '장미'], ['🌻', '해바라기'], ['🌱', '새싹'], ['🌳', '나무'], ['⭐', '별'], ['🌙', '달'], ['🎩', '모자'], ['🕰️', '시계'], ['📖', '책'], ['🧸', '인형'], ['💡', '전구']] },
] as const;

export const CHARACTER_EMOJIS: string[] = CHARACTER_EMOJI_GROUPS.flatMap(({ options }) => options.map(([emoji]) => emoji));
export const DEFAULT_CHARACTER_EMOJI = '📖';
export const DEFAULT_OPENING_MESSAGE = '어서 와. 내 이야기에서 궁금한 게 있다면 물어봐도 좋아.';
export const OPENING_MESSAGE_LIMIT = 240;

export interface CharacterProfile {
  avatarEmoji?: string;
  openingMessage?: string;
}

export function validOpeningMessage(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= OPENING_MESSAGE_LIMIT
    && ![...value].some((character) => character.charCodeAt(0) < 32 && !'\t\r\n'.includes(character));
}

export function readCharacterProfile(value: { avatarEmoji?: unknown; openingMessage?: unknown }): CharacterProfile {
  return {
    ...(typeof value.avatarEmoji === 'string' && CHARACTER_EMOJIS.includes(value.avatarEmoji) ? { avatarEmoji: value.avatarEmoji } : {}),
    ...(validOpeningMessage(value.openingMessage) ? { openingMessage: value.openingMessage.trim() } : {}),
  };
}

type CharacterIdentity = Pick<CharacterChatbotDraft, 'characterName' | 'bookTitle'>;

export function matchCharacterEmoji({ bookTitle, characterName }: CharacterIdentity): string | undefined {
  const book = bookTitle.replace(/\s/g, '');
  const name = characterName.trim().replace(/\s/g, '');
  if (book.includes('마당을나온암탉') && name === '잎싹') return '🐔';
  if (book.includes('마당을나온암탉') && name === '초록머리') return '🦆';
  if (book.includes('아드님') && book.includes('진지드세요') && name === '범수') return '👦';
  if (name.includes('피노키오')) return '🤥';
  if (/왕자|공주/.test(name)) return name.includes('공주') ? '👸' : '🤴';
  const matches: [RegExp, string][] = [
    [/여우/, '🦊'], [/늑대/, '🐺'], [/돼지/, '🐷'], [/암탉|수탉/, '🐔'], [/오리/, '🦆'],
    [/장미/, '🌹'], [/토끼/, '🐰'], [/고양이/, '🐱'], [/거북/, '🐢'], [/요정/, '🧚'], [/마법사/, '🧙'],
  ];
  return matches.find(([pattern]) => pattern.test(name))?.[1];
}

export function resolvedCharacterProfile(character: CharacterIdentity & CharacterProfile): Required<CharacterProfile> {
  return {
    avatarEmoji: character.avatarEmoji ?? matchCharacterEmoji(character) ?? DEFAULT_CHARACTER_EMOJI,
    openingMessage: character.openingMessage ?? DEFAULT_OPENING_MESSAGE,
  };
}
