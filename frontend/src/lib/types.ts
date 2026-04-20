export interface Bullet {
  id: string;
  text: string;
  intent?: string;
  _original?: string; // Stored to allow instant undo to AI generation
}

export interface Experience {
  id: string;
  company: string;
  role: string;
  dates: string;
  tailored_bullets: Bullet[];
}

export interface JDAnalysis {
  language: string;
  aspirational_title: string;
  domain: string;
  keywords: string[];
  intent_stack?: string[];
  register?: {
    voice: string;
    vocabulary: string;
    focus: string;
    avoid: string[];
  };
  recommended_template: string;
}

export interface TailoredCV {
  meta: {
    aspirational_title: string;
    domain: string;
    generated_at: string;
  };
  profile: {
    name: string;
    summary: string;
    contact: Record<string, string>;
    languages: string[];
    education: Array<Record<string, string>>;
  };
  skills: Array<{
    category: string;
    skills: string[];
    selected: boolean[];
  }>;
  interests: string[];
  experiences: Experience[];
}

export interface Template {
  id: string;
  filename: string;
  display_name: string;
  thumbnail_url: string;
  locked: boolean;
}