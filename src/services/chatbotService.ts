import { readCharacterProfile, type CharacterProfile } from '../types/characterProfile';
import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocsFromServer,
  query,
  where,
} from 'firebase/firestore';
import {
  CHARACTER_DRAFT_LIMITS,
  type CharacterChatbotDraft,
  type CharacterDraftField,
  type SavedCharacterChatbot,
} from '../types/chatbot';
import type { BookChoice } from '../types/library';
import { saveLibraryChatbot } from './libraryService';
import { firebaseAuth, firestoreDb } from './firebase';

function ownedChatbots(uid: string) {
  if (!firestoreDb || !uid || firebaseAuth?.currentUser?.uid !== uid) {
    throw new Error('로그인 상태를 확인해 주세요.');
  }
  return collection(firestoreDb, 'chatbots');
}

function cleanDraft(draft: CharacterChatbotDraft): CharacterChatbotDraft {
  const fields = Object.keys(CHARACTER_DRAFT_LIMITS) as CharacterDraftField[];
  return Object.fromEntries(fields.map((name) => {
    const raw = draft[name];
    const value = typeof raw === 'string' ? raw.trim() : '';
    if (!value || value.length > CHARACTER_DRAFT_LIMITS[name]) {
      throw new Error('챗봇의 필수 항목과 글자 수를 확인해 주세요.');
    }
    return [name, value];
  })) as unknown as CharacterChatbotDraft;
}

export async function listOwnChatbots(uid: string): Promise<SavedCharacterChatbot[]> {
  const snapshot = await getDocsFromServer(query(ownedChatbots(uid), where('ownerId', '==', uid)));
  const chatbots = snapshot.docs.map((item) => ({ ...item.data(), id: item.id }) as SavedCharacterChatbot);
  return chatbots.sort((a, b) =>
    b.updatedAt.seconds - a.updatedAt.seconds
    || b.updatedAt.nanoseconds - a.updatedAt.nanoseconds
    || a.id.localeCompare(b.id),
  );
}

function chatbotDocument(uid: string, id: string) {
  if (!id || id.includes('/')) throw new Error('이 챗봇을 찾을 수 없어요.');
  return doc(ownedChatbots(uid), id);
}

export async function getOwnChatbot(uid: string, id: string): Promise<CharacterChatbotDraft & CharacterProfile> {
  const snapshot = await getDocFromServer(chatbotDocument(uid, id));
  if (!snapshot.exists() || snapshot.data().ownerId !== uid) {
    throw new Error('이 챗봇을 찾을 수 없어요.');
  }
  return { ...cleanDraft(snapshot.data() as CharacterChatbotDraft), ...readCharacterProfile(snapshot.data()) };
}

export async function saveOwnChatbot(uid: string, draft: CharacterChatbotDraft, id?: string, book?: BookChoice, profile?: CharacterProfile) {
  return saveLibraryChatbot(uid, cleanDraft(draft), id, book, profile);
}

export async function deleteOwnChatbot(uid: string, id: string) {
  await deleteDoc(chatbotDocument(uid, id));
}
