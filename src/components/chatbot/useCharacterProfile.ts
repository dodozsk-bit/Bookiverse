import { useCallback, useEffect, useRef, useState } from 'react';
import { AI_CLASS_REQUIRED } from '../../types/aiAccess';
import { generateCharacterProfile, TrialChatRequestError } from '../../services/trialChatService';
import type { CharacterChatbotDraft } from '../../types/chatbot';
import { DEFAULT_OPENING_MESSAGE, resolvedCharacterProfile, type CharacterProfile } from '../../types/characterProfile';

type Generation = { profile?: CharacterProfile; error?: string; pending?: boolean; classRequired?: boolean };

export function useCharacterProfile(draft: CharacterChatbotDraft, initial: CharacterProfile, enabled: boolean) {
  const [avatar, setAvatar] = useState<string>();
  const [opening, setOpening] = useState<string>();
  const openingRevision = useRef(0);
  const requestRef = useRef<AbortController | null>(null);
  const requested = useRef(new Set<string>());
  const [results, setResults] = useState<Record<string, Generation>>({});
  const key = JSON.stringify(draft);
  const activeKey = useRef(key);
  useEffect(() => { activeKey.current = key; }, [key]);
  const result = results[key];
  const generationPending = Object.values(results).some(({ pending }) => pending);

  const generate = useCallback((explicit = false) => {
    if (requestRef.current || (!explicit && requested.current.has(key))) return;
    requested.current.add(key);
    const controller = new AbortController();
    requestRef.current = controller;
    const revision = openingRevision.current;
    setResults((previous) => ({ ...previous, [key]: { ...previous[key], pending: true, error: undefined } }));
    void generateCharacterProfile(JSON.parse(key) as CharacterChatbotDraft, controller.signal).then((profile) => {
      if (controller.signal.aborted) return;
      setResults((previous) => ({ ...previous, [key]: { profile } }));
      if (explicit && activeKey.current === key && openingRevision.current === revision) setOpening(undefined);
    }, (error: unknown) => {
      if (controller.signal.aborted) return;
      setResults((previous) => ({ ...previous, [key]: {
        profile: previous[key]?.profile,
        classRequired: error instanceof TrialChatRequestError && error.code === AI_CLASS_REQUIRED,
        error: error instanceof Error ? error.message : '첫인사를 만들지 못했어요.',
      } }));
    }).finally(() => {
      if (requestRef.current === controller) requestRef.current = null;
    });
  }, [key]);

  useEffect(() => () => requestRef.current?.abort(), []);

  useEffect(() => {
    if (enabled && !initial.openingMessage && opening === undefined && !generationPending) generate();
  }, [enabled, initial.openingMessage, opening, generationPending, generate]);

  const profile = resolvedCharacterProfile({
    ...draft,
    avatarEmoji: avatar ?? initial.avatarEmoji ?? result?.profile?.avatarEmoji,
    openingMessage: opening ?? result?.profile?.openingMessage ?? initial.openingMessage ?? DEFAULT_OPENING_MESSAGE,
  });

  return {
    profile, pending: generationPending, error: result?.error, classRequired: result?.classRequired,
    changed: avatar !== undefined || opening !== undefined || Boolean(result?.profile),
    setAvatar,
    setOpening(message: string) {
      openingRevision.current++;
      setOpening(message);
    },
    regenerate: () => generate(true),
  };
}
