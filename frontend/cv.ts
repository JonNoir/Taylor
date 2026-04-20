export interface Bullet {
  id: string;
  text: string;
  intent: string;
  _original?: string; // To allow "Undo" to AI version
}

export interface Experience {
  company: string;
  role: string;
  dates: string;
  tailored_bullets: Bullet[];
}

export interface TailoredCV {
  meta: {
    target_language: string;
    aspirational_title: string;
    domain: string;
  };
  profile: {
    name: string;
    summary: string;
    contact: {
      email: string;
      phone: string;
      linkedin?: string;
    };
  };
  experiences: Experience[];
}