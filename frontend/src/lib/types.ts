export interface CVComponent {
  id: string;
  visible: boolean;
}

export interface BulletComponent extends CVComponent {
  text: string;
  intent: string;
  _original: string;
  canRegen: true; 
}

export interface SkillItem extends CVComponent {
  label: string;
}

export interface SkillCategory extends CVComponent {
  category: string;
  skills: SkillItem[];
}

export interface ExperienceSection extends CVComponent {
  company: string;
  role: string;
  dates: string;
  tailored_bullets: BulletComponent[];
}

export interface ContactSection extends CVComponent {
  email: string;
  phone: string;
  linkedin: string;
  github: string;
}

export interface AboutSection extends CVComponent {
  summary: string;
  canRegen: true;
}

export interface HeaderSection extends CVComponent {
  aspirational_title: string;
  name: string;
  picture: string; // <-- ADD THIS
}

export interface EducationEntry extends CVComponent {
  school: string;
  major: string;
  dates: string;
}

export interface HobbySection extends CVComponent {
  hobbies: SkillItem[]; 
}

export interface TailoredCV {
  header: HeaderSection;
  about: AboutSection;
  contact: ContactSection;
  experiences: ExperienceSection[];
  skills: SkillCategory[];
  education: EducationEntry[];
  hobbies: HobbySection;
}

export interface JDAnalysis {
  aspirational_title: string;
  domain: string;
  intent_stack: string[];
  keywords: string[];
  register: {
    voice: string;
    vocabulary: string;
    focus: string;
    avoid: string[];
  };
  language?: string;
}
