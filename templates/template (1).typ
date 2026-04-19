// ============================================================
//  CV TEMPLATE — Dark Navy Sidebar + Clean Right Panel
//  Reads from: tailored_cv.json + Master_Profile.json
// ============================================================

#let cv_data     = json("tailored_cv.json")
#let master_data = json("Master_Profile.json")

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
  // FIX: Paint the navy sidebar background on every page via background
  background: place(
    top + left,
    rect(width: 175pt, height: 100%, fill: navy)
  )
)
// FIX: Single font — no more "unknown font family" warnings
#set text(font: "Arial", size: 10pt)
#set par(leading: 0.55em)

// ============================================================
//  HELPER: sidebar section heading
// ============================================================
#let sidebar-section(title) = {
  v(14pt)
  text(fill: white, size: 8pt, weight: "bold", tracking: 2pt)[#upper(title)]
  v(4pt)
  line(length: 100%, stroke: 0.5pt + rgb("#3a4f6e"))
  v(6pt)
}

// ============================================================
//  HELPER: main section heading
// ============================================================
#let main-section(title) = {
  v(16pt)
  text(fill: section-color, size: 9pt, weight: "regular", tracking: 3pt)[#upper(title)]
  v(3pt)
  line(length: 100%, stroke: 0.6pt + rule-color)
  v(8pt)
}

// ============================================================
//  HELPER: contact row with icon badge
// ============================================================
#let contact-row(icon, value) = {
  if value != none and value != "" {
    grid(
      columns: (20pt, 1fr),
      gutter: 4pt,
      align(center + horizon,
        box(
          width: 16pt, height: 16pt,
          radius: 8pt,
          fill: rgb("#1e3560"),
          stroke: 0.5pt + rgb("#3a4f6e"),
          align(center + horizon,
            text(fill: white, size: 7.5pt)[#icon]
          )
        )
      ),
      align(horizon, text(fill: sidebar-text, size: 8.5pt)[#value])
    )
    v(5pt)
  }
}

// ============================================================
//  LAYOUT
//  FIX: Use pad() instead of box(height:100%) so content
//  flows naturally across pages without being locked to one.
// ============================================================
#grid(
  columns: (175pt, 1fr),

  // ══════════════════════════════════════════
  //  LEFT SIDEBAR
  // ══════════════════════════════════════════
  pad(x: 16pt, y: 24pt)[

    // --- PHOTO: always render profile.jpg directly ---
    #align(center)[
      #box(
        width: 110pt, height: 110pt,
        radius: 55pt,
        stroke: none,
        clip: true,
        image("profile.jpg", width: 110pt, height: 110pt, fit: "cover")
      )
    ]

    #v(18pt)

    // --- ABOUT / SUMMARY ---
    #sidebar-section("About Me")
    #text(fill: sidebar-text, size: 8.5pt, style: "italic")[
    // Use the AI tailored summary if it exists, otherwise fallback to the master
    #cv_data.at("summary", default: master_data.personal_info.at("summary", default: ""))
    ]

    // --- CONTACT ---
    #sidebar-section("Contact")
    #contact-row("✆", master_data.personal_info.contact.at("phone", default: ""))
    #contact-row("✉", master_data.personal_info.contact.email)
    #contact-row("in", master_data.personal_info.contact.at("linkedin", default: ""))
    #contact-row("gh", master_data.personal_info.contact.at("github", default: ""))


// --- EDUCATION ---
#sidebar-section("Education")
#for edu in master_data.personal_info.at("education", default: ()) {
  // Major
  text(fill: white, size: 8.5pt, weight: "bold")[#edu.at("Major", default: "")]
  v(-2pt)
  // School 
  text(fill: sidebar-text, size: 8pt, style: "italic")[#edu.at("School", default: "")]
  v(-2pt)
  // Dates
  text(fill: sidebar-muted, size: 7.5pt)[#edu.at("Dates", default: "")]
  v(8pt) // Space between different degrees if you have more than one
}

// --- SKILLS ---
#sidebar-section("Skills")
#for cat in master_data.master_skills {
  let clean_cat = cat.category.trim()
  
  if clean_cat != "Hobby & Interests" and clean_cat != "Languages" {
    // Ensures the category and its skills stay on the same page
    block(breakable: false, width: 100%)[
      #text(fill: white, size: 8pt, weight: "bold")[#cat.category]
      #v(2pt)
      #text(fill: sidebar-muted, size: 7.5pt)[
        // We wrap the skills in #par to set the 'leading' (line spacing)
        #par(leading: 0.4em)[#cat.skills.join("  ·  ")]
      ]
      #v(10pt) 
    ]
  }
}

// --- LANGUAGES ---
  #sidebar-section("Languages")
  #for lang in master_data.personal_info.languages {
    text(fill: sidebar-text, size: 8.5pt)[-- #lang]
    linebreak()
  }

  // --- INTERESTS ---
  #sidebar-section("Interests")
  #let interest_node = master_data.master_skills.find(c => c.category == "Hobby & Interests")
  #if interest_node != none {
    // Inside a script block { }, we don't need the # before for
    for hobby in interest_node.skills {
      text(fill: sidebar-text, size: 8.5pt)[-- #hobby]
      linebreak()
    }
  }
],

  // ══════════════════════════════════════════
  //  RIGHT MAIN PANEL
  // ══════════════════════════════════════════
  pad(left: 28pt, right: 24pt, top: 32pt, bottom: 24pt)[

    // --- NAME & TITLE BLOCK ---
    #text(fill: navy, size: 28pt, weight: "bold")[#master_data.personal_info.name]
    #v(2pt) // Slightly tighter gap to the name
    
    // Making the title bold and bigger so it's not "shy"
    #text(
      fill: rgb("#444e5e"), // Slightly darker for better contrast
      size: 17pt,           // Increased from 13pt
      weight: "medium",     // Heavier than "light" for confidence
      tracking: 1.2pt       // Elegant spacing between letters
    )[
        #cv_data.at("aspirational_title", default: "Professional Specialist")
    ]
    #v(8pt)
    #line(length: 100%, stroke: 0.5pt + rule-color)

    // --- PROFESSIONAL EXPERIENCE ---
    #main-section("Professional Experience")

    #for exp in cv_data.experiences {
    // Wrap the entire entry in an unbreakable block to prevent orphans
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
        text(fill: rgb("#333"), size: 9pt)[#bullet],
      )
      v(2pt)
    }
  ]
  v(10pt)
}

  ]
)
