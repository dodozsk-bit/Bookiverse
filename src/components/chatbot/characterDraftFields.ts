import { CHARACTER_DRAFT_LIMITS, type CharacterChatbotDraft, type CharacterDraftField } from '../../types/chatbot';

export interface DraftField {
  name: CharacterDraftField;
  label: string;
  hint: string;
  example: string;
  maxLength: number;
  multiline?: boolean;
}

export const DRAFT_STEPS = [
  {
    label: '인물 선택',
    title: '어떤 인물을 만들고 싶나요?',
    fields: [
      {
        name: 'bookTitle',
        label: '책 제목',
        hint: '이 인물이 나오는 책의 제목을 적어 보세요.',
        example: '어린 왕자',
        maxLength: CHARACTER_DRAFT_LIMITS.bookTitle,
      },
      {
        name: 'characterName',
        label: '등장인물 이름',
        hint: '내가 만들어 보고 싶은 인물의 이름을 적어 보세요.',
        example: '여우',
        maxLength: CHARACTER_DRAFT_LIMITS.characterName,
      },
      {
        name: 'selectionReason',
        label: '이 인물을 선택한 이유',
        hint: '이 인물이 마음에 들거나 궁금해진 이유를 적어 보세요.',
        example: '친구가 되는 방법을 알려 준 장면이 기억에 남았어요.',
        maxLength: CHARACTER_DRAFT_LIMITS.selectionReason,
        multiline: true,
      },
    ],
  },
  {
    label: '인물 이해',
    title: '내가 이해한 인물을 소개해요.',
    fields: [
      {
        name: 'personality',
        label: '어떤 성격을 가진 인물인가요?',
        hint: '책을 읽으면서 이 인물이 어떤 사람이라고 느꼈나요?',
        example: '지혜롭고 친구를 소중하게 생각해요.',
        maxLength: CHARACTER_DRAFT_LIMITS.personality,
        multiline: true,
      },
      {
        name: 'speechStyle',
        label: '어떤 말투로 이야기하나요?',
        hint: '이 인물이 다른 사람과 이야기하는 모습을 떠올려 보세요.',
        example: '차분하고 다정하게 이야기해요.',
        maxLength: CHARACTER_DRAFT_LIMITS.speechStyle,
        multiline: true,
      },
      {
        name: 'situation',
        label: '어떤 일을 겪었나요?',
        hint: '기억에 남는 사건을 하나 골라 적어 보세요.',
        example: '어린 왕자에게 길들인다는 것의 의미를 알려 주었어요.',
        maxLength: CHARACTER_DRAFT_LIMITS.situation,
        multiline: true,
      },
      {
        name: 'actionsAndThoughts',
        label: '그때 어떤 생각이나 마음이 들었을까요?',
        hint: '그 일을 겪은 인물에게 어떤 마음이 들었을지 상상해 보세요.',
        example: '어린 왕자와 헤어지는 것이 슬프지만 친구가 된 것을 후회하지 않았을 것 같아요.',
        maxLength: CHARACTER_DRAFT_LIMITS.actionsAndThoughts,
        multiline: true,
      },
      {
        name: 'textualEvidence',
        label: '왜 그렇게 생각했나요?',
        hint: '책 속 장면이나 인물의 말과 행동을 떠올려 보세요. 그 부분을 보고 어떤 생각이 들었는지 적어 보세요.',
        example: '여우가 밀밭을 보면 어린 왕자의 금빛 머리카락을 떠올릴 수 있다고 말했기 때문이에요.',
        maxLength: CHARACTER_DRAFT_LIMITS.textualEvidence,
        multiline: true,
      },
    ],
  },
  {
    label: '챗봇 완성',
    title: '내가 만든 인물과 만나 보세요.',
  },
] as const satisfies readonly [
  { label: string; title: string; fields: readonly DraftField[] },
  { label: string; title: string; fields: readonly DraftField[] },
  { label: string; title: string },
];

export const EMPTY_CHARACTER_DRAFT: CharacterChatbotDraft = {
  bookTitle: '',
  characterName: '',
  selectionReason: '',
  personality: '',
  speechStyle: '',
  situation: '',
  actionsAndThoughts: '',
  textualEvidence: '',
};

export function draftFieldId(name: CharacterDraftField) {
  return `character-draft-${name}`;
}
