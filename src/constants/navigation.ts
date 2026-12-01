import type { LucideIcon } from 'lucide-react';
import {
  BookOpenCheck,
  Bot,
  GraduationCap,
  Home,
  LayoutDashboard,
  LibraryBig,
  MessagesSquare,
  Radio,
  School,
  UserRound,
  Users,
  WandSparkles,
} from 'lucide-react';
import type { ActivityTone } from '../types/bookiverse';

export interface NavItem {
  id: string;
  label: string;
  mobileLabel: string;
  path: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  {
    id: 'home',
    label: '홈',
    mobileLabel: '홈',
    path: '/',
    icon: Home,
  },
  {
    id: 'create',
    label: '챗봇 만들기',
    mobileLabel: '만들기',
    path: '/create',
    icon: WandSparkles,
  },
  {
    id: 'chat',
    label: '챗봇과 대화하기',
    mobileLabel: '대화하기',
    path: '/chat',
    icon: MessagesSquare,
  },
  {
    id: 'library',
    label: '나의 서재',
    mobileLabel: '서재',
    path: '/library',
    icon: LibraryBig,
  },
  {
    id: 'hot-seating',
    label: '디지털 핫시팅',
    mobileLabel: '핫시팅',
    path: '/hot-seating',
    icon: Users,
  },
  {
    id: 'classes',
    label: '나의 학급',
    mobileLabel: '학급',
    path: '/classes',
    icon: School,
  },
  {
    id: 'mypage',
    label: '마이페이지',
    mobileLabel: '마이',
    path: '/mypage',
    icon: UserRound,
  },
];

export const TEACHER_NAV_ITEMS: NavItem[] = [
  {
    id: 'teacher-dashboard',
    label: '교사 대시보드',
    mobileLabel: '대시보드',
    path: '/teacher',
    icon: LayoutDashboard,
  },
  {
    id: 'teacher-classes',
    label: '나의 학급',
    mobileLabel: '학급',
    path: '/teacher/classes',
    icon: School,
  },
  {
    id: 'teacher-students',
    label: '학생 관리',
    mobileLabel: '학생',
    path: '/teacher/students',
    icon: GraduationCap,
  },
  {
    id: 'teacher-chatbots',
    label: '챗봇 관리',
    mobileLabel: '챗봇',
    path: '/teacher/chatbots',
    icon: Bot,
  },
  {
    id: 'teacher-records',
    label: '독서 기록 관리',
    mobileLabel: '독서기록',
    path: '/teacher/records',
    icon: BookOpenCheck,
  },
  {
    id: 'teacher-hot-seating',
    label: '핫시팅 관리',
    mobileLabel: '핫시팅',
    path: '/teacher/hot-seating',
    icon: Radio,
  },
];

export interface HomeActivityItem {
  id: string;
  title: string;
  description: string;
  path: string;
  tone: ActivityTone;
  icon: LucideIcon;
}

export const HOME_ACTIVITIES: HomeActivityItem[] = [
  {
    id: 'create',
    title: '챗봇 만들기',
    description: '내가 해석한 책 속 인물을 나만의 챗봇으로 만들어 보세요.',
    path: '/create',
    tone: 'sage',
    icon: WandSparkles,
  },
  {
    id: 'chat',
    title: '챗봇과 대화하기',
    description: '친구들이 만든 등장인물과 대화하며 다양한 생각을 만나 보세요.',
    path: '/chat',
    tone: 'lavender',
    icon: MessagesSquare,
  },
  {
    id: 'library',
    title: '나의 서재',
    description: '나의 책과 등장인물을 모으고 학급 친구들이 공유한 책을 만나 보세요.',
    path: '/library',
    tone: 'beige',
    icon: LibraryBig,
  },
  {
    id: 'hot-seating',
    title: '디지털 핫시팅',
    description: '직접 책 속 등장인물이 되어 친구들의 질문에 답해 보세요.',
    path: '/hot-seating',
    tone: 'blue',
    icon: Users,
  },
];
