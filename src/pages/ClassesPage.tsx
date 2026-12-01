import { ClassBookList } from '../components/library/BookLists';
import { TabBar } from '../components/TabBar';
import { ClassChatbotGallery } from '../components/chatbot/ClassChatbotGallery';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ChevronRight, Copy, School } from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams, useParams } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { useAuth } from '../contexts/AuthContext';
import {
  createClass,
  getClassDetails,
  joinClass,
  listClasses,
  type ClassDetails,
  type ClassSummary,
} from '../services/classService';
import './ClassesPage.css';

type LoadState<T> = { data: T } | { error: string } | null;

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : '잠시 후 다시 시도해 주세요.';
}

function useClassData<T>(load: () => Promise<T>, version: number) {
  const [state, setState] = useState<LoadState<T>>(null);
  useEffect(() => {
    let active = true;
    load().then(
      (data) => { if (active) setState({ data }); },
      (error) => { if (active) setState({ error: errorMessage(error) }); },
    );
    return () => { active = false; };
  }, [load, version]);
  return [state, setState] as const;
}

function LoadingResult({ error, retry }: { error?: string; retry: () => void }) {
  if (!error) return <p role="status">학급을 불러오고 있어요.</p>;
  return (
    <div className="surface-card classes-card">
      <p role="alert">{error}</p>
      <button type="button" className="btn btn-soft-sage" onClick={retry}>다시 시도</button>
    </div>
  );
}

function ClassList({ uid, teacher, base }: { uid: string; teacher: boolean; base: string }) {
  const navigate = useNavigate();
  const [listParams] = useSearchParams();
  const classSuffix = listParams.get('view') === 'library' ? '?view=library' : '';
  const [load] = useState(() => () => listClasses(uid));
  const [version, setVersion] = useState(0);
  const [state, setState] = useClassData<ClassSummary[]>(load, version);
  const [showForm, setShowForm] = useState(false);
  const [value, setValue] = useState('');
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState('');
  const busy = useRef(false);
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const action = teacher ? '학급 만들기' : '학급 참여하기';
  const classes = state && 'data' in state ? state.data : null;
  const openForm = (
    <button type="button" className="btn btn-primary" onClick={() => setShowForm(true)}>
      {action}
    </button>
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setFormError('');
    try {
      const result = teacher ? await createClass(uid, value) : await joinClass(uid, value.trim().toUpperCase());
      if (active.current) {
        navigate(`${base}/${result.id}`, {
          state: { alreadyJoined: 'alreadyJoined' in result && result.alreadyJoined },
        });
      }
    } catch (error) {
      if (active.current) setFormError(errorMessage(error));
    } finally {
      busy.current = false;
      if (active.current) setPending(false);
    }
  }

  return (
    <section className="classes-page">
      <PageHeader title="나의 학급"
        description={teacher ? '내가 만든 학급과 참여한 학생을 살펴봐요.' : '선생님께 받은 코드로 학급에 참여해요.'}
        actions={classes?.length && !showForm ? openForm : undefined}
      />
      {showForm && (
        <form className="surface-card classes-card" onSubmit={submit}>
          <label htmlFor="class-entry">{teacher ? '학급 이름' : '참여 코드'}</label>
          <input id="class-entry" autoFocus required autoComplete="off" value={value}
            maxLength={teacher ? 40 : undefined}
            autoCapitalize={teacher ? 'off' : 'characters'} spellCheck={teacher}
            placeholder={teacher ? '예: 4학년 2반' : '영문·숫자 6자리'}
            onChange={(event) => setValue(event.target.value)} disabled={pending}
          />
          {formError && <p role="alert">{formError}</p>}
          <div className="classes-actions">
            <button className="btn btn-primary" disabled={pending}>{pending ? '처리 중…' : action}</button>
            <button type="button" className="btn btn-soft-sage" disabled={pending}
              onClick={() => { setShowForm(false); setValue(''); setFormError(''); }}>취소</button>
          </div>
        </form>
      )}
      {!classes ? (
        <LoadingResult error={state && 'error' in state ? state.error : undefined}
          retry={() => { setState(null); setVersion(version + 1); }} />
      ) : classes.length ? (
        <ul className="classes-list">
          {[...classes].sort((a, b) => a.name.localeCompare(b.name, 'ko')).map(({ id, name }) => (
            <li key={id}>
              <Link className="surface-card classes-link" to={`${base}/${id}${classSuffix}`}>
                <School size={20} aria-hidden="true" />
                <span>{name}</span>
                <ChevronRight size={18} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      ) : !showForm && (
        <EmptyState icon={School} title="아직 학급이 없어요"
          description={teacher ? '학급을 만들고 학생들에게 참여 코드를 알려 주세요.' : '선생님께 받은 참여 코드를 준비해 주세요.'}
          action={openForm}
        />
      )}
    </section>
  );
}

function ClassDetail({ uid, id, base }: { uid: string; id: string; base: string }) {
  const { state: navigationState } = useLocation();
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'library' ? 'library' : 'chatbots';
  const [load] = useState(() => () => getClassDetails(uid, id));
  const [version, setVersion] = useState(0);
  const [state, setState] = useClassData<ClassDetails>(load, version);
  const [copyStatus, setCopyStatus] = useState('');
  const classroom = state && 'data' in state ? state.data : null;

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopyStatus('참여 코드를 복사했어요.');
    } catch {
      setCopyStatus('복사하지 못했어요. 화면에 나온 코드를 복사해 주세요.');
    }
  }

  return (
    <section className="classes-page">
      <Link to={base} className="btn btn-soft-sage classes-back">
        <ArrowLeft size={16} aria-hidden="true" /> 나의 학급
      </Link>
      {!classroom ? (
        <LoadingResult error={state && 'error' in state ? state.error : undefined}
          retry={() => { setState(null); setVersion(version + 1); }} />
      ) : (
        <>
          <PageHeader title={classroom.name} description={classroom.code
            ? '참여 코드를 학생들에게 알려 주세요.'
            : navigationState?.alreadyJoined ? '이미 참여한 학급이에요.' : '내가 참여한 학급이에요.'} />
          {classroom.code && (
            <section className="surface-card classes-card">
              <h2>참여 코드</h2>
              <div className="classes-actions">
                <code className="classes-code">{classroom.code}</code>
                <button type="button" className="btn btn-soft-sage" onClick={() => void copy(classroom.code!)}>
                  <Copy size={16} aria-hidden="true" /> 복사하기
                </button>
              </div>
              <p role="status">{copyStatus}</p>
            </section>
          )}
          {classroom.students && (
            <section className="surface-card classes-card">
              <h2>참여 학생 {classroom.students.length}명</h2>
              {classroom.students.length ? (
                <ul className="classes-roster">
                  {classroom.students.map((name, index) => <li key={index}>{name}</li>)}
                </ul>
              ) : <p>아직 참여한 학생이 없어요.</p>}
            </section>
          )}
          <TabBar tabs={[{ id: 'chatbots', label: '친구들의 챗봇' }, { id: 'library', label: '우리들의 서재' }]}
            activeTab={view} onChange={(value) => setParams(value === 'library' ? { view: value } : {}, { replace: true })}
            ariaLabel="학급 활동" />
          {view === 'library' ? <ClassBookList uid={uid} classId={id} base={base} />
            : <ClassChatbotGallery uid={uid} classId={id} base={base} teacher={classroom.code !== undefined} />}
        </>
      )}
    </section>
  );
}

export function ClassesPage() {
  const { userProfile } = useAuth();
  const { classId } = useParams();
  const { pathname } = useLocation();
  if (!userProfile) return null;

  const base = pathname.startsWith('/teacher/') ? '/teacher/classes' : '/classes';
  const key = `${base}:${userProfile.uid}:${userProfile.role}`;
  return classId
    ? <ClassDetail key={`${key}:${classId}`} uid={userProfile.uid} id={classId} base={base} />
    : <ClassList key={key} uid={userProfile.uid} teacher={userProfile.role === 'teacher'} base={base} />;
}
