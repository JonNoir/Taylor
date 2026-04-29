import { TailoredCV } from './types';

const cleanUrl = (url: string) => {
  if (!url) return "";
  try {
    const u = new URL(url);
    // Strip everything after the ? for LinkedIn/GitHub
    return `${u.origin}${u.pathname}`; 
  } catch (e) {
    return url;
  }
};

export function prepareCompilePayload(draft: TailoredCV): object {
  // THE ONLY place UI state is stripped before sending to Typst.
  // Every array defaults to [] — never null/undefined (Typst crashes on null).

  return {
    meta: {
      aspirational_title: draft.header?.aspirational_title ?? '',
      domain: '',
    },
    profile: {
      name: draft.header?.name ?? '',
      picture: draft.header?.picture ?? 'profile.jpg',
      summary: draft.about?.visible ? (draft.about?.summary ?? '') : '',
      contact: draft.contact?.visible ? {
        email:    draft.contact?.email    ?? '',
        phone:    draft.contact?.phone    ?? '',
        linkedin: cleanUrl(draft.contact?.linkedin ?? ''),
        github:   cleanUrl(draft.contact?.github   ?? ''),
      } : { email: '', phone: '', linkedin: '', github: '' },
      languages: [],
      education: (draft.education ?? [])
        .filter(edu => edu.visible)
        .map(({ id, visible, ...edu }) => ({
          School: edu.school ?? '',
          Major:  edu.major  ?? '',
          dates:  edu.dates  ?? '',
        })),
    },

    // FIX 1 — HOBBIES: Typst reads cv.skills looking for category === 'Hobby & Interests'
    // Inject hobbies as a skill category so the template finds it naturally.
    skills: [
      ...(draft.skills ?? [])
        .filter(cat => cat.visible)
        .map(cat => ({
          category: cat.category ?? '',
          skills: (cat.skills ?? [])
            .filter(s => s.visible)
            .map(s => s.label ?? ''),
        })),
      // Append hobbies as the final skill category only if section is visible
      ...((draft.hobbies?.visible && (draft.hobbies?.hobbies ?? []).length > 0)
        ? [{
            category: 'Hobby & Interests',
            skills: (draft.hobbies.hobbies ?? [])
              .filter(h => h.visible)
              .map(h => h.label ?? ''),
          }]
        : []),
    ],

    // Bullets sent as plain strings — template handles both string and object defensively
    experiences: (draft.experiences ?? [])
      .filter(exp => exp.visible)
      .map(exp => ({
        company: exp.company ?? '',
        role:    exp.role    ?? '',
        dates:   exp.dates   ?? '',
        tailored_bullets: (exp.tailored_bullets ?? [])
          .filter(b => b.visible)
          .map(b => b.text ?? ''),
      })),
  };
}