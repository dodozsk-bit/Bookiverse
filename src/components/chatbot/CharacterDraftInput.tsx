import type { ReactNode } from 'react';
import type { CharacterDraftField } from '../../types/chatbot';
import { draftFieldId, type DraftField } from './characterDraftFields';

interface CharacterDraftInputProps {
  field: DraftField;
  value: string;
  error?: string;
  action?: ReactNode;
  onChange: (name: CharacterDraftField, value: string) => void;
}

export function CharacterDraftInput({ field, value, error, action, onChange }: CharacterDraftInputProps) {
  const id = draftFieldId(field.name);
  const inputProps = {
    id,
    name: field.name,
    required: true,
    maxLength: field.maxLength,
    value,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': `${id}-hint ${id}-example ${id}-count${error ? ` ${id}-error` : ''}`,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(field.name, event.target.value),
  };

  return (
    <div className={`draft-field${field.name === 'textualEvidence' ? ' draft-field--evidence' : ''}${field.multiline ? '' : ' draft-field--identity'}`}>
      <label htmlFor={id}>
        {field.label} <span className="draft-required" aria-hidden="true">필수</span>
      </label>
      <p id={`${id}-hint`}>{field.hint}</p>
      <p id={`${id}-example`} className="draft-example">예시 · {field.example}</p>
      {field.multiline ? <textarea {...inputProps} rows={3} /> : <input {...inputProps} />}
      <div className="draft-field__meta">
        {action}
        {error && <span id={`${id}-error`} className="draft-error">{error}</span>}
        <span id={`${id}-count`} className="draft-count">{value.length} / {field.maxLength}자</span>
      </div>
    </div>
  );
}
