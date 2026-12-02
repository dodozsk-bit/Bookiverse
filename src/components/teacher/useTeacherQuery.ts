import { useCallback, useEffect, useRef, useState } from 'react';

type QueryState<T> =
  | { key: string; data: T }
  | { key: string; error: string }
  | null;

export function useTeacherQuery<T>(key: string | null, load: () => Promise<T>) {
  const [state, setState] = useState<QueryState<T>>(null);
  const [attempt, setAttempt] = useState(0);
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  useEffect(() => {
    if (!key) return;
    let active = true;
    const requestKey = `${key}:${attempt}`;
    void loadRef.current().then(
      (data) => {
        if (active) setState({ key: requestKey, data });
      },
      (failure) => {
        if (active) {
          setState({
            key: requestKey,
            error: failure instanceof Error ? failure.message : '데이터를 불러오지 못했어요.',
          });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [key, attempt]);

  const currentKey = key ? `${key}:${attempt}` : null;
  const data = state && currentKey && state.key === currentKey && 'data' in state ? state.data : null;
  const error = state && currentKey && state.key === currentKey && 'error' in state ? state.error : null;
  const reload = useCallback(() => setAttempt((prev) => prev + 1), []);

  return { data, error, reload };
}

