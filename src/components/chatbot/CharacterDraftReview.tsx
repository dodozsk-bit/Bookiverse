import { BookOpen, ChevronDown, Pencil, Save } from 'lucide-react';
import type { CharacterChatbotDraft, CharacterDraftField } from '../../types/chatbot';
import { CharacterTrialChat } from './CharacterTrialChat';
import { DRAFT_STEPS } from './characterDraftFields';

const PROFILE_FIELDS = [...DRAFT_STEPS[0].fields, ...DRAFT_STEPS[1].fields];

interface CharacterDraftReviewProps {
  draft: CharacterChatbotDraft;
  onEdit: (name: CharacterDraftField) => void;
  onRevise: () => void;
  onSave: () => void;
  saving: boolean;
  saveFailed: boolean;
}

export function CharacterDraftReview({ draft, onEdit, onRevise, onSave, saving, saveFailed }: CharacterDraftReviewProps) {
  return (
    <div className="draft-review">
      <section className="draft-profile" aria-labelledby="draft-profile-heading">
        <div className="draft-profile__header">
          <span className="draft-profile__icon"><BookOpen aria-hidden="true" /></span>
          <div className="draft-profile__identity">
            <h3 id="draft-profile-heading">{draft.characterName.trim()}</h3>
            <p>{draft.bookTitle.trim()}</p>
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
                  <button
                    type="button"
                    className="btn btn-secondary draft-edit"
                      disabled={saving}
                    aria-label={`${label} 수정`}
                    onClick={() => onEdit(name)}
                  >
                    <Pencil size={15} aria-hidden="true" /> 수정
                  </button>
                </dd>
              </div>
            ))}
          </dl>
        </details>
      </section>

      <CharacterTrialChat draft={draft} />

      <section className="draft-save" aria-labelledby="draft-revise-heading">
        <div>
          <h3 id="draft-revise-heading">내가 생각한 인물과 비슷한가요?</h3>
          <p>대화를 나누어 보니 어떤 점을 더하거나 바꾸고 싶나요?</p>
          <p>입력한 내용은 그대로 남아요. 해석을 수정하러 가면 시험 대화가 초기화돼요.</p>
          {saving && <p id="draft-saving" role="status">챗봇을 저장하고 있어요…</p>}
          {saveFailed && <p role="alert">저장하지 못했어요. 작성한 내용은 그대로 있으니 다시 시도해 주세요.</p>}
        </div>
        <div className="draft-save__actions">
          <button type="button" className="btn btn-secondary" onClick={onRevise} disabled={saving}>
            <Pencil size={16} aria-hidden="true" /> 해석 수정하기
          </button>
          <button type="button" className="btn btn-primary" onClick={onSave} disabled={saving} aria-describedby={saving ? 'draft-saving' : undefined}>
            <Save size={17} aria-hidden="true" /> {saving ? '저장 중…' : '챗봇 저장하기'}
          </button>
        </div>
      </section>
    </div>
  );
}
