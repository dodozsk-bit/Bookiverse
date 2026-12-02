import { ClassBookList } from '../components/library/BookLists';
import { TabBar } from '../components/TabBar';
import { ClassChatbotGallery } from '../components/chatbot/ClassChatbotGallery';
import { AvatarBadge } from '../components/Auth/AvatarBadge';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ChevronRight, Copy, Pencil, School, Search, UserMinus } from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams, useParams } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { useAuth } from '../contexts/AuthContext';
import {
  createClass,
  getClassDetails,
  joinClass,
  listClasses,
  removeStudentFromClass,
  renameClass,
  type ClassDetails,
  type ClassSummary,
} from '../services/classService';
import type { ClassStudentMember } from '../types/teacher';
import './ClassesPage.css';

type LoadState<T> = { data: T } | { error: string } | null;

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : '잠시 후 다시 시도해 주세요.';
}

function normalizeText(value: string) {
  return value.trim().normalize('NFC').toLocaleLowerCase('ko');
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

  const pageTitle = base.startsWith('/teacher') ? '학급 관리' : '나의 학급';

  return (
    <section className="classes-page">
      <PageHeader
        title={pageTitle}
        description={teacher ? '내가 만든 학급을 관리하고 참여 학생의 독서 활동을 살펴봐요.' : '선생님께 받은 코드로 학급에 참여해요.'}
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

function RemoveStudentDialog({
  student,
  pending,
  error,
  onCancel,
  onConfirm,
}: {
  student: ClassStudentMember;
  pending: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="chat-delete-dialog surface-card"
      aria-labelledby="remove-student-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) onCancel();
      }}
    >
      <h2 id="remove-student-title">{student.nickname} 학생을 학급에서 내보낼까요?</h2>
      <p>
        학급에서 내보내더라도 학생 계정, 개인 서재, 독서 기록, 제작한 챗봇 원본 및 대화 기록은 삭제되지 않아요.
        이 학급 소속과 이 학급에 공유된 연결만 해제되며, 이후 선생님도 이 학생의 비공개 기록에 접근할 수 없게 됩니다.
      </p>
      {error && <p className="draft-error" role="alert">{error}</p>}
      <div className="chat-gallery-actions">
        <button type="button" className="btn btn-secondary" disabled={pending} onClick={onCancel}>
          취소
        </button>
        <button type="button" className="btn btn-primary" disabled={pending} onClick={() => void onConfirm()}>
          {pending ? '내보내는 중…' : '학급에서 내보내기'}
        </button>
      </div>
    </dialog>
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

  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [renamePending, setRenamePending] = useState(false);
  const [renameError, setRenameError] = useState('');

  const [studentQuery, setStudentQuery] = useState('');
  const [removeTarget, setRemoveTarget] = useState<ClassStudentMember | null>(null);
  const [removePending, setRemovePending] = useState(false);
  const [removeError, setRemoveError] = useState('');
  const [rosterMessage, setRosterMessage] = useState('');

  const classroom = state && 'data' in state ? state.data : null;
  const isTeacherManageView = base.startsWith('/teacher') && classroom?.code !== undefined;

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopyStatus('참여 코드를 복사했어요.');
    } catch {
      setCopyStatus('복사하지 못했어요. 화면에 나온 코드를 복사해 주세요.');
    }
  }

  async function handleRename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!classroom || renamePending) return;
    setRenamePending(true);
    setRenameError('');
    try {
      await renameClass(uid, id, draftName);
      setEditingName(false);
      setState(null);
      setVersion((prev) => prev + 1);
    } catch (error) {
      setRenameError(errorMessage(error));
    } finally {
      setRenamePending(false);
    }
  }

  async function handleConfirmRemoveStudent() {
    if (!removeTarget || removePending) return;
    setRemovePending(true);
    setRemoveError('');
    try {
      await removeStudentFromClass(uid, id, removeTarget.uid);
      const removedName = removeTarget.nickname;
      setRemoveTarget(null);
      setRosterMessage(`${removedName} 학생의 학급 소속과 공유 연결을 해제했어요.`);
      setState(null);
      setVersion((prev) => prev + 1);
    } catch (error) {
      setRemoveError(errorMessage(error));
    } finally {
      setRemovePending(false);
    }
  }

  const members = classroom?.studentMembers ?? [];
  const searchTerm = normalizeText(studentQuery);
  const filteredMembers = members.filter((member) =>
    normalizeText(member.nickname).includes(searchTerm),
  );

  return (
    <section className="classes-page">
      <Link to={base} className="btn btn-soft-sage classes-back">
        <ArrowLeft size={16} aria-hidden="true" /> {base.startsWith('/teacher') ? '학급 관리' : '나의 학급'}
      </Link>
      {!classroom ? (
        <LoadingResult error={state && 'error' in state ? state.error : undefined}
          retry={() => { setState(null); setVersion(version + 1); }} />
      ) : (
        <>
          <PageHeader
            title={classroom.name}
            description={classroom.code
              ? '참여 코드를 학생들에게 알려 주고, 소속 학생들의 독서 포트폴리오를 살펴볼 수 있어요.'
              : navigationState?.alreadyJoined ? '이미 참여한 학급이에요.' : '내가 참여한 학급이에요.'}
            actions={isTeacherManageView && !editingName ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setDraftName(classroom.name);
                  setRenameError('');
                  setEditingName(true);
                }}
              >
                <Pencil size={16} aria-hidden="true" /> 학급 이름 수정
              </button>
            ) : undefined}
          />

          {isTeacherManageView && editingName && (
            <form className="surface-card classes-card" onSubmit={(event) => void handleRename(event)}>
              <label htmlFor="class-rename-input">새 학급 이름</label>
              <input
                id="class-rename-input"
                type="text"
                maxLength={40}
                required
                value={draftName}
                onChange={(event) => setDraftName(event.target.value)}
                disabled={renamePending}
              />
              {renameError && <p role="alert">{renameError}</p>}
              <div className="classes-actions">
                <button type="submit" className="btn btn-primary" disabled={renamePending}>
                  {renamePending ? '저장 중…' : '이름 저장하기'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={renamePending}
                  onClick={() => setEditingName(false)}
                >
                  취소
                </button>
              </div>
            </form>
          )}

          {classroom.code !== undefined && (
            <details className="classes-participation" open={isTeacherManageView || undefined}>
              <summary>학급 참여 정보 · 학생 {members.length}명</summary>
              <div className="classes-participation__content">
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

                <section className="surface-card classes-card classes-roster-section">
                  <div className="classes-roster-header">
                    <h2>참여 학생 {members.length}명</h2>
                    {members.length > 0 && (
                      <label className="classes-student-search">
                        <Search size={16} aria-hidden="true" />
                        <input
                          type="search"
                          value={studentQuery}
                          placeholder="학생 이름 검색"
                          aria-label="학생 이름 검색"
                          onChange={(event) => setStudentQuery(event.target.value)}
                        />
                      </label>
                    )}
                  </div>
                  {rosterMessage && <p role="status" className="chat-gallery-status">{rosterMessage}</p>}
                  {members.length === 0 ? (
                    <p>아직 참여한 학생이 없어요.</p>
                  ) : filteredMembers.length === 0 ? (
                    <p>검색한 이름과 일치하는 학생을 찾지 못했어요.</p>
                  ) : (
                    <ul className="classes-member-list">
                      {filteredMembers.map((member) => {
                        const portfolioUrl = `/teacher/classes/${id}/students/${encodeURIComponent(member.uid)}`;
                        return (
                          <li key={member.uid} className="classes-member-row">
                            {isTeacherManageView ? (
                              <Link to={portfolioUrl} className="classes-member-identity">
                                <AvatarBadge avatarId={member.avatarId} size="sm" />
                                <span>{member.nickname}</span>
                              </Link>
                            ) : (
                              <span className="classes-member-identity">
                                <AvatarBadge avatarId={member.avatarId} size="sm" />
                                <span>{member.nickname}</span>
                              </span>
                            )}
                            {isTeacherManageView && (
                              <div className="classes-actions">
                                <Link to={portfolioUrl} className="btn btn-soft-sage">
                                  상세 보기
                                </Link>
                                <button
                                  type="button"
                                  className="btn btn-secondary"
                                  onClick={() => {
                                    setRemoveError('');
                                    setRemoveTarget(member);
                                  }}
                                >
                                  <UserMinus size={15} aria-hidden="true" /> 내보내기
                                </button>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>
            </details>
          )}

          <TabBar tabs={[{ id: 'chatbots', label: '친구들의 챗봇' }, { id: 'library', label: '우리들의 서재' }]}
            activeTab={view} onChange={(value) => setParams(value === 'library' ? { view: value } : {}, { replace: true })}
            ariaLabel="학급 활동" />
          {view === 'library' ? <ClassBookList uid={uid} classId={id} base={base} />
            : <ClassChatbotGallery uid={uid} classId={id} base={base} teacher={classroom.code !== undefined} />}

          {removeTarget && (
            <RemoveStudentDialog
              student={removeTarget}
              pending={removePending}
              error={removeError}
              onCancel={() => setRemoveTarget(null)}
              onConfirm={handleConfirmRemoveStudent}
            />
          )}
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
