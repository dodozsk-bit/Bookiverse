import { BookOpen, ChevronDown, Pencil } from 'lucide-react';
import type { CharacterChatbotDraft, CharacterDraftField } from '../../types/chatbot';
import { DRAFT_STEPS } from './characterDraftFields';

const PROFILE_FIELDS = [...DRAFT_STEPS[0].fields, ...DRAFT_STEPS[1].fields];

interface CharacterInterpretationProps {
  draft: CharacterChatbotDraft;
  onEdit?: (name: CharacterDraftField) => void;
  editingDisabled?: boolean;
}

export function CharacterInterpretation({ draft, onEdit, editingDisabled }: CharacterInterpretationProps) {
  return (
    <section className="draft-profile" aria-labelledby="draft-profile-heading">
      <div className="draft-profile__header">
        <span className="draft-profile__icon"><BookOpen aria-hidden="true" /></span>
        <div className="draft-profile__identity">
          <h3 id="draft-profile-heading">{onEdit ? draft.characterName.trim() : '인물 해석'}</h3>
          {onEdit && <p>{draft.bookTitle.trim()}</p>}
        </div>
      </div>
      <p className="draft-profile__summary"><strong>성격</strong> {draft.personality.trim()}</p>
      <details className="draft-profile__disclosure">
        <summary>
          <span className="draft-profile__show">상세 프로필 펼치기</span>
          <span className="draft-profile__hide">상세 프로필 접기</span>
          <ChevronDown size={17} aria-hidden="true" />
        </summary>
        <dl className="draft-profile__details">
          {PROFILE_FIELDS.map(({ name, label }) => (
            <div className="draft-profile__detail" key={name}>
              <dt>{label}</dt>
              <dd>
                <p>{draft[name].trim()}</p>
                {onEdit && <button
                  type="button"
                  className="btn btn-secondary draft-edit"
                  disabled={editingDisabled}
                  aria-label={`${label} 수정`}
                  onClick={() => onEdit(name)}
                >
                  <Pencil size={15} aria-hidden="true" /> 수정
                </button>}
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </section>
  );
}
