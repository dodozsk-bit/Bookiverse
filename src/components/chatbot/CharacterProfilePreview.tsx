import { Link } from 'react-router-dom';
import { useId, useState } from 'react';
import { Pencil, RotateCcw, Smile } from 'lucide-react';
import type { CharacterChatbotDraft } from '../../types/chatbot';
import { CHARACTER_EMOJI_GROUPS, DEFAULT_OPENING_MESSAGE, OPENING_MESSAGE_LIMIT, type CharacterProfile } from '../../types/characterProfile';
import { CharacterEmoji } from './CharacterEmoji';

export function CharacterProfilePreview({ draft, profile, pending, error, classRequired, disabled, onAvatar, onOpening, onGenerate }: {
  draft: CharacterChatbotDraft;
  profile: Required<CharacterProfile>;
  pending: boolean;
  error?: string;
  classRequired?: boolean;
  disabled: boolean;
  onAvatar: (emoji: string) => void;
  onOpening: (message: string) => void;
  onGenerate: () => void;
}) {
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const avatarLabel = CHARACTER_EMOJI_GROUPS.flatMap(({ options }) => options).find(([emoji]) => emoji === profile.avatarEmoji)?.[1];

  return (
    <section className="character-profile-preview surface-card" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>내가 해석한 인물을 만나 볼까요?</h3>
      <div className="character-profile-preview__identity">
        <CharacterEmoji character={{ ...draft, ...profile }} className="character-card__avatar character-profile-preview__avatar" />
        <div>
          <strong>{draft.characterName}</strong>
          <p>『{draft.bookTitle}』 · {avatarLabel} 이모지</p>
        </div>
        <button type="button" className="btn btn-soft-sage" disabled={disabled} aria-expanded={choosing}
          onClick={() => setChoosing(!choosing)}>
          <Smile size={17} aria-hidden="true" /> 이모지 변경
        </button>
      </div>
      {choosing && (
        <div className="character-emoji-picker">
          {CHARACTER_EMOJI_GROUPS.map(({ label, options }) => (
            <fieldset key={label} disabled={disabled}>
              <legend>{label}</legend>
              <div>
                {options.map(([emoji, name]) => (
                  <button key={emoji} type="button" className="btn btn-secondary touch-target" aria-label={name}
                    aria-pressed={profile.avatarEmoji === emoji} onClick={() => onAvatar(emoji)}>{emoji}</button>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
      )}
      <div className="character-profile-preview__opening">
        <h4>{draft.characterName}의 첫인사</h4>
        {editing ? (
          <label className="draft-field">
            <span>첫인사 직접 쓰기</span>
            <textarea autoFocus rows={3} maxLength={OPENING_MESSAGE_LIMIT} disabled={disabled}
              value={profile.openingMessage} onChange={(event) => onOpening(event.target.value)} />
            <small>{profile.openingMessage.length} / {OPENING_MESSAGE_LIMIT}자</small>
          </label>
        ) : (
          <p className="draft-chat__bubble">{profile.openingMessage.trim() || DEFAULT_OPENING_MESSAGE}</p>
        )}
      </div>
      {pending && <p role="status">인물의 성격과 말투를 바탕으로 첫인사를 만들고 있어요…</p>}
      {error && <p role="status">{error} 기본 인사나 내 문구로도 챗봇을 완성할 수 있어요.</p>}
      <div className="chat-gallery-actions">
        {classRequired && <Link to="/classes" className="btn btn-soft-sage">학급 참여하기</Link>}
        <button type="button" className="btn btn-secondary" disabled={disabled || pending || classRequired}
          onClick={() => { setEditing(false); onGenerate(); }}>
          <RotateCcw size={17} aria-hidden="true" /> 첫인사 다시 만들기
        </button>
        <button type="button" className="btn btn-secondary" disabled={disabled} aria-pressed={editing}
          onClick={() => setEditing(!editing)}>
          <Pencil size={17} aria-hidden="true" /> {editing ? '수정 마치기' : '첫인사 직접 수정'}
        </button>
        {profile.openingMessage !== DEFAULT_OPENING_MESSAGE && (
          <button type="button" className="btn btn-secondary" disabled={disabled} onClick={() => onOpening(DEFAULT_OPENING_MESSAGE)}>
            기본 인사 사용
          </button>
        )}
      </div>
    </section>
  );
}
