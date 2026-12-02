import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { GraduationCap, Search } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { fetchTeacherDashboard } from '../../services/teacherService';
import { AvatarBadge } from '../../components/Auth/AvatarBadge';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { formatTeacherDateTime } from '../../components/teacher/teacherFormat';
import {
  TeacherClassSelector,
  TeacherLoadPanel,
  TeacherNoClassGuide,
} from '../../components/teacher/TeacherShared';
import { useTeacherQuery } from '../../components/teacher/useTeacherQuery';

function normalizeText(value: string) {
  return value.trim().normalize('NFC').toLocaleLowerCase('ko');
}

export function TeacherStudentsPage() {
  const { userProfile } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedClassId = searchParams.get('classId') ?? undefined;
  const [query, setQuery] = useState('');
  const uid = userProfile?.uid;
  const { data, error, reload } = useTeacherQuery(
    uid ? `students:${uid}:${requestedClassId ?? 'default'}` : null,
    () => fetchTeacherDashboard(uid!, requestedClassId, 'all'),
  );

  const selectedClass = data?.selectedClass ?? null;
  const term = normalizeText(query);
  const students = (data?.students ?? []).filter((student) =>
    normalizeText(student.nickname).includes(term),
  );

  return (
    <div className="page-stack">
      <PageHeader
        title="학생 관리"
        description="담당 학급에 소속된 학생을 검색하고 개별 독서 포트폴리오로 바로 이동해 보세요."
        actions={
          data && data.classes.length > 0 && selectedClass ? (
            <TeacherClassSelector
              classes={data.classes}
              selectedClassId={selectedClass.id}
              onChange={(nextClassId) => {
                const next = new URLSearchParams(searchParams);
                next.set('classId', nextClassId);
                setSearchParams(next, { replace: true });
              }}
            />
          ) : undefined
        }
      />

      {!data ? (
        <TeacherLoadPanel
          loadingMessage="학생 목록을 불러오고 있어요…"
          error={error}
          onRetry={reload}
        />
      ) : !selectedClass ? (
        <TeacherNoClassGuide />
      ) : data.students.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          tone="blue"
          title="아직 이 학급에 참여한 학생이 없어요"
          description={`학급 관리에서 참여 코드(${selectedClass.code})를 확인해 학생들에게 안내해 주세요.`}
          action={
            <Link to={`/teacher/classes/${selectedClass.id}`} className="btn btn-primary">
              학급 관리로 이동
            </Link>
          }
        />
      ) : (
        <>
          <div className="chat-gallery-controls">
            <label className="chat-gallery-search">
              <span>학생 이름 찾기</span>
              <span>
                <Search size={17} aria-hidden="true" />
                <input
                  type="search"
                  placeholder="학생 닉네임 검색"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </span>
            </label>
            <Link to={`/teacher/classes/${selectedClass.id}`} className="btn btn-secondary">
              학급 관리에서 학생 내보내기
            </Link>
          </div>

          {students.length === 0 ? (
            <EmptyState
              icon={Search}
              tone="blue"
              title="검색한 학생을 찾지 못했어요"
              description="학생 닉네임의 일부를 다시 입력해 보세요."
            />
          ) : (
            <div className="teacher-table-wrap surface-card" role="region" aria-label="학생별 활동 현황" tabIndex={0}>
              <table className="teacher-table">
                <thead>
                  <tr>
                    <th scope="col">학생 이름</th>
                    <th scope="col">독서 활동 기록</th>
                    <th scope="col">제작 챗봇</th>
                    <th scope="col">대화 활동</th>
                    <th scope="col">최근 활동일</th>
                    <th scope="col">포트폴리오</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((student) => {
                    const url = `/teacher/classes/${selectedClass.id}/students/${encodeURIComponent(student.uid)}`;
                    return (
                      <tr key={student.uid}>
                        <td>
                          <Link to={url} className="teacher-student-link">
                            <AvatarBadge avatarId={student.avatarId} size="sm" />
                            <span>{student.nickname}</span>
                          </Link>
                        </td>
                        <td>{student.recordCount}건</td>
                        <td>{student.chatbotCount}개</td>
                        <td>{student.sessionCount}세션</td>
                        <td>{formatTeacherDateTime(student.lastActivityAt)}</td>
                        <td>
                          <Link to={url} className="btn btn-soft-sage teacher-table-btn">
                            상세 보기
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
