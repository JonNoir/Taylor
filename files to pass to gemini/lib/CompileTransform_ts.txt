import { TailoredCV } from './types';

const cleanUrl = (url: string) => {
  if (!url || typeof url !== 'string') return "";
  
  let normalized = url.trim();
  
  // If it's just text without protocol, try to make it a URL
  if (normalized && !/^https?:\/\//i.test(normalized)) {
    // Handle common cases like "linkedin.com/in/..." or just domain names
    normalized = `https://${normalized}`;
  }

  try {
    const u = new URL(normalized);
    // Return clean origin + pathname, no query params or fragments
    const result = `${u.origin}${u.pathname}`;
    return result;
  } catch (e) {
    // If URL parsing fails, return empty instead of the broken URL
    // This prevents Typst from crashing
    return "";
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