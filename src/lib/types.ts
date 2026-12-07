export type TaskStatus = "todo" | "active" | "done";
export type Priority = "urgent" | "high" | "normal" | "low";
export type ChapterStatus = "todo" | "active" | "ready" | "mastered";
export type ContextType = "academic" | "personal" | "project";
export type Period = "s1" | "s2" | "year";
export type TermKind = "s1" | "s2" | "custom";
export type WidgetType = "image" | "countdown" | "links" | "progress" | "checklist";
export type TagColor = "gray" | "brown" | "orange" | "yellow" | "green" | "blue" | "purple" | "pink" | "red";

export interface Profile {
  theme: string;
  font?: string;
  icon_weight?: "regular" | "bold";
  active_term_id: string | null;
  course_columns: number;
}

export interface Context {
  id: string;
  name: string;
  type: ContextType;
  icon: string;
  color: TagColor;
  sort: number;
}

export interface Year {
  id: string;
  name: string;
  sort: number;
}

export interface Term {
  id: string;
  year_id: string;
  name: string;
  kind: TermKind;
  start_date: string | null;
  end_date: string | null;
  /** Only for custom periods (e.g. resits): which courses it contains. */
  course_ids?: string[];
  sort: number;
}

export interface Course {
  id: string;
  year_id: string;
  name: string;
  icon: string;
  color: TagColor;
  period: Period;
  note: string;
  sort: number;
}

export interface Chapter {
  id: string;
  course_id: string;
  title: string;
  status: ChapterStatus;
  sort: number;
}

export interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  context_id: string | null;
  course_id: string | null;
  priority: Priority;
  due_date: string | null;
  sort: number;
  completed_at: string | null;
  created_at: string;
}

export type LinkAlign = "fill" | "left" | "center" | "right";

export interface LinkItem {
  id: string;
  label: string;
  url: string;
  icon: string;
}
export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface WidgetConfigs {
  image: { dataUrl?: string; url?: string; rotate?: boolean };
  countdown: {
    title?: string;
    bg?: string;
    color?: string;
    useTerm?: boolean; // use the selected semester's dates
    start?: string;
    end?: string;
  };
  links: { title?: string; items?: LinkItem[]; align?: LinkAlign };
  progress: { title?: string };
  checklist: { title?: string; items?: ChecklistItem[] };
}

export interface Widget<T extends WidgetType = WidgetType> {
  id: string;
  type: T;
  config: WidgetConfigs[T];
  sort: number;
}
