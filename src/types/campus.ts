export type TabType = 'academics' | 'assistant' | 'attendance' | 'notices' | 'resources' | 'services';
export type UserRole = 'STUDENT' | 'TEACHER' | 'ADMIN';
export type AttendanceRole = 'STUDENT' | 'TEACHER' | 'STAFF';

export interface CampusResponse {
  answer: string;
  department: string;
  location: string;
  actionSteps: string[];
  proTip: string;
}

export interface StudyResponse {
  summaryPoints: string[];
  analogy: string;
  mcqs: { question: string; options: string[]; answer: string }[];
  vivaQuestion: string;
  vivaAnswer: string;
}

export interface IssueResponse {
  ticketId: string;
  category: string;
  department: string;
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  sla: string;
  formalSummary: string;
  autoAction: string;
  status?: 'OPEN' | 'RESOLVED';
}

export interface AttendanceResponse {
  role: AttendanceRole;
  metricLabel: string;
  percentage: number;
  status: 'SAFE' | 'WARNING' | 'CRITICAL_SHORTAGE';
  actionPlan: string;
  advisorNote: string;
  draftDocument: string;
}

export interface NoticeResponse {
  headline: string;
  tldr: string[];
  deadlines: { event: string; date: string }[];
  requiredDocs: string[];
  targetAudience: string;
}

export interface ResourceResponse {
  resourceName: string;
  availabilityStatus: 'AVAILABLE' | 'LIMITED' | 'BOOKED';
  location: string;
  allocationDetails: string;
  nextAvailableSlot: string;
}