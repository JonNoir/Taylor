// ============================================================
//  CV TEMPLATE — Dark Navy Sidebar + Clean Right Panel
//  Reads ONLY from: tailored_cv.json (Decoupled Architecture)
// ============================================================

#let cv_data = json("tailored_cv.json")

// --- COLOUR PALETTE ---
#let navy         = rgb("#0d1b3e")
#let accent       = rgb("#5b4fcf")
#let sidebar-text  = rgb("#cdd5e0")
#let sidebar-muted = rgb("#8a97aa")
#let section-color = rgb("#1a2e5a")
#let rule-color    = rgb("#d0d5e0")

// --- PAGE SETUP ---
#set page(
  paper: "a4",
  margin: (top: 0pt, bottom: 0pt, left: 0pt, right: 0pt),
  background: place(
    top + left,
    rect(width: 175pt, height: 100%, fill: navy)
  )
)
#set text(font: "Arial", size: 10pt)
#set par(leading: 0.55em)

// --- HELPERS ---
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
  if value != none and value != "" {
    grid(
      columns: (20pt, 1fr),
      gutter: 4pt,
      align(center + horizon,
        box(
          width: 16pt, height: 16pt, radius: 8pt,
          fill: rgb("#1e3560"), stroke: 0.5pt + rgb("#3a4f6e"),
          align(center + horizon, text(fill: white, size: 7.5pt)[#icon])
        )
      ),
      align(horizon, text(fill: sidebar-text, size: 8.5pt)[#value])
    )
    v(5pt)
  }
}

// ============================================================
//  LAYOUT
// ============================================================
#grid(
  columns: (175pt, 1fr),

  // ══════════════════════════════════════════
  //  LEFT SIDEBAR
  // ══════════════════════════════════════════
  pad(x: 16pt, y: 24pt)[

    #align(center)[
      #box(
        width: 110pt, height: 110pt, radius: 55pt,
        clip: true, image("profile.jpg", width: 110pt, height: 110pt, fit: "cover")
      )
    ]

    #v(18pt)

    // --- ABOUT / SUMMARY (SSOT) ---
    #sidebar-section("About Me")
    #text(fill: sidebar-text, size: 8.5pt, style: "italic")[
      #cv_data.profile.at("summary", default: "")
    ]

    // --- CONTACT (SSOT) ---
    #sidebar-section("Contact")
    #contact-row("✆", cv_data.profile.contact.at("phone", default: ""))
    #contact-row("✉", cv_data.profile.contact.at("email", default: ""))
    #contact-row("in", cv_data.profile.contact.at("linkedin", default: ""))
    #contact-row("gh", cv_data.profile.contact.at("github", default: ""))

    // --- EDUCATION (SSOT) ---
    #sidebar-section("Education")
    #for edu in cv_data.profile.at("education", default: ()) {
      text(fill: white, size: 8.5pt, weight: "bold")[#edu.at("Major", default: "")]
      v(-2pt)
      text(fill: sidebar-text, size: 8pt, style: "italic")[#edu.at("School", default: "")]
      v(-2pt)
      // Note: lowercase 'dates' used here to match Master_Profile.json standard
      text(fill: sidebar-muted, size: 7.5pt)[#edu.at("dates", default: "")]
      v(8pt)
    }

    // --- SKILLS (SSOT) ---
    #sidebar-section("Skills")
    #for cat in cv_data.skills {
      let clean_cat = cat.category.trim()
      if clean_cat != "Hobby & Interests" and clean_cat != "Languages" {
        block(breakable: false, width: 100%)[
          #text(fill: white, size: 8pt, weight: "bold")[#cat.category]
          #v(2pt)
          #text(fill: sidebar-muted, size: 7.5pt)[
            #par(leading: 0.4em)[#cat.skills.join("  ·  ")]
          ]
          #v(10pt) 
        ]
      }
    }

    // --- LANGUAGES (SSOT) ---
    #sidebar-section("Languages")
    #for lang in cv_data.profile.at("languages", default: ()) {
      text(fill: sidebar-text, size: 8.5pt)[-- #lang]
      linebreak()
    }

    // --- INTERESTS (SSOT) ---
    #sidebar-section("Interests")
    #for hobby in cv_data.at("interests", default: ()) {
      text(fill: sidebar-text, size: 8.5pt)[-- #hobby]
      linebreak()
    }
  ],

  // ══════════════════════════════════════════
  //  RIGHT MAIN PANEL
  // ══════════════════════════════════════════
  pad(left: 28pt, right: 24pt, top: 32pt, bottom: 24pt)[

    // --- NAME & TITLE (SSOT) ---
    #text(fill: navy, size: 28pt, weight: "bold")[#cv_data.profile.name]
    #v(2pt) 
    
    #text(
      fill: rgb("#444e5e"), 
      size: 17pt,           
      weight: "medium",     
      tracking: 1.2pt       
    )[
        #cv_data.meta.at("aspirational_title", default: "Professional Specialist")
    ]
    #v(8pt)
    #line(length: 100%, stroke: 0.5pt + rule-color)

    // --- PROFESSIONAL EXPERIENCE ---
    #main-section("Professional Experience")

    #for exp in cv_data.experiences {
      block(breakable: false, width: 100%)[
        #grid(
          columns: (1fr, auto),
          text(fill: navy, size: 10pt, weight: "bold")[#exp.company],
          text(fill: rgb("#888"), size: 8.5pt)[#exp.dates],
        )
        #v(1pt)
        #text(fill: accent, size: 9pt, style: "italic")[#exp.role]
        #v(4pt)

        #for bullet in exp.tailored_bullets {
          grid(
            columns: (10pt, 1fr),
            gutter: 3pt,
            text(fill: accent, size: 9pt)[-],
            text(fill: rgb("#333"), size: 9pt)[#bullet.text],
          )
          v(2pt)
        }
      ]
      v(10pt)
    }
  ]
)