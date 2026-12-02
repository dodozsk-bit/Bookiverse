import { CharacterProfilePreview } from './CharacterProfilePreview';
import type { useCharacterProfile } from './useCharacterProfile';
import { ArrowLeft, Save } from 'lucide-react';
import type { CharacterChatbotDraft, CharacterDraftField } from '../../types/chatbot';
import { CharacterTrialChat } from './CharacterTrialChat';
import { CharacterInterpretation } from './CharacterInterpretation';

interface CharacterDraftReviewProps {
  draft: CharacterChatbotDraft;
  characterProfile: ReturnType<typeof useCharacterProfile>;
  onEdit: (name: CharacterDraftField) => void;
  onRevise: () => void;
  onSave: () => void;
  saving: boolean;
  saveFailed: string;
}

export function CharacterDraftReview({ draft, characterProfile, onEdit, onRevise, onSave, saving, saveFailed }: CharacterDraftReviewProps) {
  return (
    <div className="draft-review draft-review--editor">
      <CharacterProfilePreview draft={draft} profile={characterProfile.profile}
        pending={characterProfile.pending} error={characterProfile.error} classRequired={characterProfile.classRequired} disabled={saving}
        onAvatar={characterProfile.setAvatar} onOpening={characterProfile.setOpening} onGenerate={characterProfile.regenerate} />
      <CharacterInterpretation avatarEmoji={characterProfile.profile.avatarEmoji} draft={draft} onEdit={onEdit} editingDisabled={saving} />

      <CharacterTrialChat draft={{ ...draft, ...characterProfile.profile }} />

      <section className="draft-save" aria-labelledby="draft-revise-heading">
        <div>
          <h3 id="draft-revise-heading">공유 설정과 챗봇 완성</h3>
          <p>저장한 뒤 내 챗봇 목록에서 학급 공유를 설정할 수 있어요. 이전 단계로 돌아가면 시험 대화가 초기화돼요.</p>
          {saving && <p id="draft-saving" role="status">챗봇을 저장하고 있어요…</p>}
          {saveFailed && <p role="alert">{saveFailed}</p>}
        </div>
        <div className="draft-actions">
          <button type="button" className="btn btn-secondary" onClick={onRevise} disabled={saving}>
            <ArrowLeft size={17} aria-hidden="true" /> 이전 단계
          </button>
          <button type="button" className="btn btn-primary" onClick={onSave} disabled={saving} aria-describedby={saving ? 'draft-saving' : undefined}>
            <Save size={17} aria-hidden="true" /> {saving ? '저장 중…' : '챗봇 저장하기'}
          </button>
        </div>
      </section>
    </div>
  );
}
