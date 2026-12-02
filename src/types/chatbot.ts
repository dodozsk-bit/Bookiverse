import type { CharacterProfile } from './characterProfile.ts';

/** The student's interpretation, captured before a chatbot is saved. */
export interface CharacterChatbotDraft {
  bookTitle: string;
  characterName: string;
  selectionReason: string;
  personality: string;
  speechStyle: string;
  situation: string;
  actionsAndThoughts: string;
  textualEvidence: string;
}

export type CharacterDraftField = keyof CharacterChatbotDraft;

export const CHARACTER_DRAFT_LIMITS = {
  bookTitle: 200,
  characterName: 40,
  selectionReason: 300,
  personality: 300,
  speechStyle: 300,
  situation: 300,
  actionsAndThoughts: 300,
  textualEvidence: 500,
} satisfies Record<CharacterDraftField, number>;

export const TRIAL_QUESTION_LIMIT = 500;
export const TRIAL_REPLY_LIMIT = 1000;
export const TRIAL_HISTORY_TURNS = 6;

export interface TrialTurn {
  question: string;
  reply: string;
}

export interface TrialChatRequest {
  draft: CharacterChatbotDraft;
  history: TrialTurn[];
  question: string;
  openingMessage?: string;
}

export type SavedChatRequest = Omit<TrialChatRequest, 'draft' | 'openingMessage'> & {
  chatbotId: string;
  sessionId?: string;
  turnId?: string;
};
export type ChatRequest = TrialChatRequest | SavedChatRequest;

export type SavedCharacterChatbot = CharacterChatbotDraft & CharacterProfile & {
  id: string;
  ownerId: string;
  visibility: 'private';
  createdAt: import('firebase/firestore').Timestamp;
  updatedAt: import('firebase/firestore').Timestamp;
};

export interface SharedChatbotCard extends Pick<CharacterProfile, 'avatarEmoji'> {
  id: string;
  bookTitle: string;
  characterName: string;
  creatorNickname: string;
}

export interface SharedChatbotInterpretation {
  card: SharedChatbotCard;
  draft: Partial<CharacterChatbotDraft>;
}

export interface ChatbotSharingStatus {
  classes: { id: string; name: string }[];
  byChatbot: Record<string, string[]>;
}
