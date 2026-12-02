import { matchCharacterEmoji, DEFAULT_CHARACTER_EMOJI, type CharacterProfile } from '../../types/characterProfile';
import type { CharacterChatbotDraft } from '../../types/chatbot';

export function CharacterEmoji({ character, className = 'character-card__avatar' }: {
  character: Pick<CharacterChatbotDraft, 'characterName' | 'bookTitle'> & CharacterProfile;
  className?: string;
}) {
  return <span className={`${className} character-emoji`} aria-hidden="true">
    {character.avatarEmoji ?? matchCharacterEmoji(character) ?? DEFAULT_CHARACTER_EMOJI}
  </span>;
}
