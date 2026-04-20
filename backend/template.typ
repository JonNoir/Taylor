// ============================================================
//  TAYLOR CV TEMPLATE v3.0 — Defensive Data Binding
//  Schema: { meta, profile, skills, experiences }
// ============================================================

#let cv = json("tailored_cv.json")

#let navy         = rgb("#0d1b3e")
#let accent       = rgb("#5b4fcf")
#let sidebar-text  = rgb("#cdd5e0")
#let sidebar-muted = rgb("#8a97aa")
#let section-color = rgb("#1a2e5a")
#let rule-color    = rgb("#d0d5e0")

#set page(
  paper: "a4",
  margin: (top: 0pt, bottom: 0pt, left: 0pt, right: 0pt),
  background: place(top + left, rect(width: 175pt, height: 100%, fill: navy))
)
#set text(font: "Arial", size: 10pt)
#set par(leading: 0.55em)

#let sidebar-section(title) = {
  v(14pt)
  text(fill: white, size: 8pt, weight: "bold", tracking: 2pt)[#upper(title)]
  v(4pt)
  line(length: 100%, stroke: 0.5pt + rgb("#3a4f6e"))
  v(6pt)
}

#let main-section(title) = {
  v(16pt)
  text(fill: section-color, size: 9pt, weight: "regular", tracking: 3pt)[#upper(title)]
  v(3pt)
  line(length: 100%, stroke: 0.6pt + rule-color)
  v(8pt)
}

#let contact-row(icon, value) = {
  if value != none and str(value) != "" {
    grid(
      columns: (20pt, 1fr),
      gutter: 4pt,
      align(center + horizon,
        box(width: 16pt, height: 16pt, radius: 8pt, fill: rgb("#1e3560"),
          align(center + horizon, text(fill: white, size: 7.5pt)[#icon])
        )
      ),
      align(horizon, text(fill: sidebar-text, size: 8.5pt)[#value])
    )
    v(5pt)
  }
}

// Safe string helper — prevents Typst crash on null/none values
#let safe(val) = {
  if val == none { "" } else { str(val) }
}

// ============================================================
//  LAYOUT
// ============================================================
#grid(
  columns: (175pt, 1fr),

  // LEFT SIDEBAR
  pad(x: 16pt, y: 24pt)[
    #align(center)[
      #box(width: 110pt, height: 110pt, radius: 55pt, clip: true,
        image("profile.jpg", width: 110pt, height: 110pt, fit: "cover")
      )
    ]
    #v(18pt)

    #sidebar-section("About Me")
    #text(fill: sidebar-text, size: 8.5pt, style: "italic")[
      #safe(cv.profile.at("summary", default: ""))
    ]

    #sidebar-section("Contact")
    #contact-row("✆", cv.profile.at("contact", default: (:)).at("phone", default: ""))
    #contact-row("✉", cv.profile.at("contact", default: (:)).at("email", default: ""))
    #contact-row("in", cv.profile.at("contact", default: (:)).at("linkedin", default: ""))

    #sidebar-section("Education")
    #for edu in cv.profile.at("education", default: ()) {
      text(fill: white, size: 8.5pt, weight: "bold")[#safe(edu.at("School", default: ""))]
      v(-2pt)
      text(fill: sidebar-text, size: 8pt, style: "italic")[#safe(edu.at("Major", default: ""))]
      v(-2pt)
      text(fill: sidebar-muted, size: 7.5pt)[#safe(edu.at("dates", default: ""))]
      v(8pt)
    }

// SKILLS — items are plain strings after api.ts sanitization
    // Object fallback included for safety
    #sidebar-section("Skills")
    #for cat in cv.at("skills", default: ()) {
      let cat_name = safe(cat.at("category", default: ""))
      if cat_name != "Hobby & Interests" and cat_name != "Languages" and cat_name != "" {
        let raw_skills = cat.at("skills", default: ())
        let skill_strings = ()
        for s in raw_skills {
          if type(s) == str {
            skill_strings = skill_strings + (s,)
          } else {
            let is_enabled = s.at("isEnabled", default: true)
            let lbl = safe(s.at("label", default: ""))
            if lbl != "" and is_enabled { skill_strings = skill_strings + (lbl,) }
          }
        }
        if skill_strings.len() > 0 {
          block(breakable: false, width: 100%)[
            #text(fill: white, size: 8pt, weight: "bold")[#cat_name]
            #v(2pt)
            #text(fill: sidebar-muted, size: 7.5pt)[
              #par(leading: 0.4em)[#skill_strings.join("  ·  ")]
            ]
            #v(10pt)
          ]
        }
      }
    }

    #for cat in cv.at("skills", default: ()) {
      let cat_name = safe(cat.at("category", default: ""))
      if cat_name == "Hobby & Interests" {
        let raw_skills = cat.at("skills", default: ())
        let skill_strings = ()
        for s in raw_skills {
          if type(s) == str {
            skill_strings = skill_strings + (s,)
          } else {
            let is_enabled = s.at("isEnabled", default: true)
            let lbl = safe(s.at("label", default: ""))
            if lbl != "" and is_enabled { skill_strings = skill_strings + (lbl,) }
          }
        }
        if skill_strings.len() > 0 {
          sidebar-section("Interests")
          block(breakable: false, width: 100%)[
            #text(fill: sidebar-muted, size: 7.5pt)[
              #par(leading: 0.4em)[#skill_strings.join("  ·  ")]
            ]
            #v(10pt)
          ]
        }
      }
    }
  ],

  // RIGHT MAIN PANEL
  pad(left: 28pt, right: 24pt, top: 32pt, bottom: 24pt)[
    #text(fill: navy, size: 28pt, weight: "bold")[
      #safe(cv.profile.at("name", default: ""))
    ]
    #v(2pt)
    #text(fill: rgb("#444e5e"), size: 17pt, weight: "medium", tracking: 1.2pt)[
      #safe(cv.meta.at("aspirational_title", default: ""))
    ]
    #v(8pt)
    #line(length: 100%, stroke: 0.5pt + rule-color)

    #main-section("Professional Experience")

    #for exp in cv.at("experiences", default: ()) {
      grid(
        columns: (1fr, auto),
        text(fill: navy, size: 10pt, weight: "bold")[#safe(exp.at("company", default: ""))],
        text(fill: rgb("#888"), size: 8.5pt)[#safe(exp.at("dates", default: ""))],
      )
      v(1pt)
      text(fill: accent, size: 9pt, style: "italic")[#safe(exp.at("role", default: ""))]
      v(4pt)

      // FIX: bullets are {id, text, intent, _original} objects
      // Handle both object and plain string formats defensively
      for bullet in exp.at("tailored_bullets", default: ()) {
        let btext = ""
        if type(bullet) == str {
          btext = bullet
        } else {
          btext = safe(bullet.at("text", default: ""))
        }
        if btext != "" {
          grid(
            columns: (10pt, 1fr),
            gutter: 3pt,
            text(fill: accent, size: 9pt)[—],
            text(fill: rgb("#333"), size: 9pt)[#btext],
          )
          v(2pt)
        }
      }
      v(10pt)
    }
  ]
)
