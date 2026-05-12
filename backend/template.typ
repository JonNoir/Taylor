// ============================================================
//  TAYLOR CV TEMPLATE v3.1 (MAIN)
//  Bulletproof version to prevent 500 errors
// ============================================================

#let cv = json("tailored_cv.json")

// SAFEGUARDS: Ensure we always have dictionaries to prevent .at() crashes
#let profile = cv.at("profile", default: (:))
#let meta = cv.at("meta", default: (:))
#let contact = profile.at("contact", default: (:))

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
  if value != none and (
    (type(value) == str and value != "") or 
    (type(value) == content and value !=[])
  ) {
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

#let safe(val) = {
  if val == none { "" } else { str(val) }
}

// ============================================================
//  LAYOUT
// ============================================================
#grid(
  columns: (175pt, 1fr),

  // ── LEFT SIDEBAR ─────────────────────────────────────────
  pad(x: 16pt, y: 24pt)[

    // PICTURE
    #align(center)[
      #let pic_file = profile.at("picture", default: "profile.jpg")
      #box(width: 110pt, height: 110pt, radius: 55pt, clip: true)[
        // We only attempt to load if it's not empty. (Note: file must exist on backend!)
        #if pic_file != "" and pic_file != "profile.jpg" {
          image(pic_file, width: 110pt, height: 110pt, fit: "cover")
        }
      ]
    ]
    #v(18pt)

    // ABOUT
    #sidebar-section("About Me")
    #text(fill: sidebar-text, size: 8.5pt, style: "italic")[
      #safe(profile.at("summary", default: ""))
    ]

    // CONTACT (Clean Hyperlinks)
    #sidebar-section("Contact")
    #let li-url = contact.at("linkedin", default: "")
    #let gh-url = contact.at("github", default: "")

    #contact-row("✆", contact.at("phone", default: ""))
    #contact-row("✉", contact.at("email", default: ""))
    
    #if li-url != "" {
      let li-label = li-url.replace("https://", "").replace("www.", "").split("?").at(0)
      contact-row("in", link(li-url)[#li-label])
    }
    
    #if gh-url != "" {
      let gh-label = gh-url.replace("https://", "").replace("www.", "")
      contact-row("gh", link(gh-url)[#gh-label])
    }

    // EDUCATION
    #sidebar-section("Education")
    #for edu in profile.at("education", default: ()) {
      text(fill: white, size: 8.5pt, weight: "bold")[#safe(edu.at("School", default: ""))]
      v(-2pt)
      text(fill: sidebar-text, size: 8pt, style: "italic")[#safe(edu.at("Major", default: ""))]
      v(-2pt)
      text(fill: sidebar-muted, size: 7.5pt)[#safe(edu.at("dates", default: ""))]
      v(8pt)
    }

    // SKILLS
    #sidebar-section("Skills")
    #for cat in cv.at("skills", default: ()) {
      let cat_name = safe(cat.at("category", default: ""))
      let raw_skills = cat.at("skills", default: ())

      let skill_strings = ()
      for s in raw_skills {
        if type(s) == str and s != "" {
          skill_strings = skill_strings + (s,)
        }
      }

      if cat_name != "Hobby & Interests" and cat_name != "" and skill_strings.len() > 0 {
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

    // LANGUAGES
    #let langs = profile.at("languages", default: ())
    #if langs.len() > 0 {
      sidebar-section("Languages")
      for lang in langs {
        text(fill: sidebar-text, size: 8.5pt)[— #safe(lang)]
        linebreak()
      }
    }

    // INTERESTS
    #for cat in cv.at("skills", default: ()) {
      let cat_name = safe(cat.at("category", default: ""))
      if cat_name == "Hobby & Interests" {
        let raw = cat.at("skills", default: ())
        let items = ()
        for s in raw {
          if type(s) == str and s != "" { items = items + (s,) }
        }
        if items.len() > 0 {
          sidebar-section("Interests")
          for item in items {
            text(fill: sidebar-text, size: 8.5pt)[— #item]
            linebreak()
          }
        }
      }
    }
  ],

  // ── RIGHT MAIN PANEL ──────────────────────────────────────
  pad(left: 28pt, right: 24pt, top: 32pt, bottom: 24pt)[

    #text(fill: navy, size: 28pt, weight: "bold")[
      #safe(profile.at("name", default: ""))
    ]
    #v(2pt)
    #text(fill: rgb("#444e5e"), size: 17pt, weight: "medium", tracking: 1.2pt)[
      #safe(meta.at("aspirational_title", default: ""))
    ]
    #v(8pt)
    #line(length: 100%, stroke: 0.5pt + rule-color)

    #main-section("Professional Experience")

    #for exp in cv.at("experiences", default: ()) {
      block(breakable: false, width: 100%)[
        #grid(
          columns: (1fr, auto),
          text(fill: navy, size: 10pt, weight: "bold")[#safe(exp.at("company", default: ""))],
          text(fill: rgb("#888"), size: 8.5pt)[#safe(exp.at("dates", default: ""))],
        )
        #v(1pt)
        #text(fill: accent, size: 9pt, style: "italic")[#safe(exp.at("role", default: ""))]
        #v(4pt)

        #for bullet in exp.at("tailored_bullets", default: ()) {
          let btext = if type(bullet) == str { bullet } else { safe(bullet.at("text", default: "")) }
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
      ]
      v(10pt)
    }
  ]
)