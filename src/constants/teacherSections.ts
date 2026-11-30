import type { LucideIcon } from 'lucide-react';
import {
  BookOpenCheck,
  Bot,
  GraduationCap,
  Radio,
  School,
} from 'lucide-react';
import type { ActivityTone } from '../types/bookiverse';

export type TeacherSectionKey =
  | 'classes'
  | 'students'
  | 'chatbots'
  | 'records'
  | 'hot-seating';

export interface TeacherSectionConfig {
  key: TeacherSectionKey;
  path: string;
  title: string;
  description: string;
  tone: ActivityTone;
  icon: LucideIcon;
  emptyTitle: string;
  emptyDescription: string;
  actionLabel: string;
  plannedItems: string[];
}

export const TEACHER_SECTIONS: Record<TeacherSectionKey, TeacherSectionConfig> = {
  classes: {
    key: 'classes',
    path: '/teacher/classes',
    title: '학급 관리',
    description:
      '수업을 운영할 학급을 만들고 초대 코드를 관리하는 교사 전용 공간입니다.',
    tone: 'sage',
    icon: School,
    emptyTitle: '아직 개설된 학급이 없어요',
    emptyDescription:
      '학급 관리 기능이 연결되면 새 학급을 만들고, 학생 참여용 학급 코드를 발급·관리할 수 있어요.',
    actionLabel: '새 학급 만들기 (준비 중)',
    plannedItems: [
      '학급 이름 및 학년·반 정보 생성',
      '학생 참여용 학급 초대 코드 발급 및 재발급',
      '담당 교사 기준 학급별 활동 공간 분리 관리',
    ],
  },
  students: {
    key: 'students',
    path: '/teacher/students',
    title: '학생 관리',
    description:
      '내가 담당하는 학급에 참여한 학생 목록과 닉네임·활동 현황을 확인합니다.',
    tone: 'blue',
    icon: GraduationCap,
    emptyTitle: '참여 중인 학생 목록이 비어 있어요',
    emptyDescription:
      '교사가 개설한 학급에 학생이 참여하면, 담당 학급 학생들의 닉네임과 참여 현황만 안전하게 확인할 수 있어요.',
    actionLabel: '학급별 학생 보기 (준비 중)',
    plannedItems: [
      '내가 관리하는 학급 소속 학생만 제한적으로 조회',
      '실명 대신 학생이 설정한 닉네임과 기본 아바타 확인',
      '학급 내 학생 참여 현황 및 활동 통계 요약',
    ],
  },
  chatbots: {
    key: 'chatbots',
    path: '/teacher/chatbots',
    title: '챗봇 관리',
    description:
      '우리 반 학생들이 만든 등장인물 챗봇과 작품 해석 내용을 살펴보고 지도합니다.',
    tone: 'lavender',
    icon: Bot,
    emptyTitle: '아직 등록된 학생 챗봇이 없어요',
    emptyDescription:
      '챗봇 제작 및 학급 연동이 완료되면 담당 학급 학생들이 만든 등장인물 챗봇과 책 속 근거를 한눈에 확인할 수 있어요.',
    actionLabel: '챗봇 검토 기준 설정 (준비 중)',
    plannedItems: [
      '담당 학급 학생이 만든 등장인물 챗봇 목록 조회',
      '학생의 등장인물 해석 및 책 속 근거 확인',
      '학급 공유 공개 여부 관리 및 수업 피드백 연결',
    ],
  },
  records: {
    key: 'records',
    path: '/teacher/records',
    title: '독서 기록 관리',
    description:
      '담당 학급 학생들이 남긴 독서 감상과 별점 기록을 살펴보고 독서 지도에 활용합니다.',
    tone: 'beige',
    icon: BookOpenCheck,
    emptyTitle: '아직 모인 학생 독서 기록이 없어요',
    emptyDescription:
      '우리들의 서재 기능이 연결되면 담당 학급 학생들의 읽은 책 목록과 감상평을 학급 단위로 확인할 수 있어요.',
    actionLabel: '독서 기록 내보내기 (준비 중)',
    plannedItems: [
      '담당 학급 학생별 읽은 책 수 및 감상 기록 확인',
      '작품별 학생 반응 모음 살펴보기',
      '수업 활용을 위한 학급 독서 현황 요약',
    ],
  },
  'hot-seating': {
    key: 'hot-seating',
    path: '/teacher/hot-seating',
    title: '핫시팅 관리',
    description:
      '수업 중 진행되는 디지털 핫시팅 활동방을 열고 학생들의 질문·답변 활동을 안내합니다.',
    tone: 'blue',
    icon: Radio,
    emptyTitle: '진행 중인 학급 핫시팅 활동방이 없어요',
    emptyDescription:
      '실시간 핫시팅 기능이 연결되면 수업 주제에 맞는 활동방을 열고 학생 참여 흐름을 조율할 수 있어요.',
    actionLabel: '수업용 활동방 열기 (준비 중)',
    plannedItems: [
      '수업용 디지털 핫시팅 활동방 개설 및 종료',
      '등장인물 역할 배정 및 질문 흐름 확인',
      '학급 내 안전한 토론 진행을 위한 활동 관리',
    ],
  },
};

