// ============================================================
//  TAYLOR CV TEMPLATE v3.5 (EXECUTIVE BRUTALIST)
//  Design: Chloe Berger Reference - Pixel Perfect
// ============================================================

#let cv = json("tailored_cv.json")

// --- DEFENSIVE DATA BINDING ---
#let profile = cv.at("profile", default: (:))
#let meta    = cv.at("meta", default: (:))
#let contact = profile.at("contact", default: (:))

// --- STYLE CONFIG ---
#let slate      = rgb("#64748b") // Exact Slate Blue-Gray
#let line-gray  = rgb("#cbd5e1")
#let body-gray  = rgb("#334155")
#let light-gray = rgb("#94a3b8")

#let safe(val) = if val == none { "" } else { str(val) }

// --- ICONS (Monochrome SVGs) ---
#let loc_svg = "<svg viewBox='0 0 24 24' xmlns='http://www.w3.org/2000/svg'><rect width='24' height='24' rx='3' fill='#64748b'/><path fill='#ffffff' d='M12 6c-2.21 0-4 1.79-4 4 0 3 4 8 4 8s4-5 4-8c0-2.21-1.79-4-4-4zm0 5.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z'/></svg>"
#let phone_svg = "<svg viewBox='0 0 24 24' xmlns='http://www.w3.org/2000/svg'><rect width='24' height='24' rx='3' fill='#64748b'/><path fill='#ffffff' d='M7.76 10.24c1.22 2.4 3.16 4.34 5.56 5.56l1.86-1.86c.23-.23.57-.3.86-.2.95.31 1.97.48 3.02.48.46 0 .84.38.84.84v2.95c0 .46-.38.84-.84.84C10.6 18.85 5.15 13.4 5.15 4.94c0-.46.38-.84.84-.84h2.95c.46 0 .84.38.84.84 0 1.05.17 2.07.48 3.02.1.29.03.63-.2.86l-1.86 1.86z'/></svg>"
#let mail_svg = "<svg viewBox='0 0 24 24' xmlns='http://www.w3.org/2000/svg'><rect width='24' height='24' rx='3' fill='#64748b'/><path fill='#ffffff' d='M19 6H5c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm0 2l-7 4.38L5 8V6l7 4.38L19 6v2z'/></svg>"

#let loc_icon = image(bytes(loc_svg), width: 11pt)
#let phone_icon = image(bytes(phone_svg), width: 11pt)
#let mail_icon = image(bytes(mail_svg), width: 11pt)

// --- PAGE SETUP ---
#set page(
  paper: "a4",
  margin: (top: 30pt, bottom: 40pt, left: 40pt, right: 40pt)
)
#set text(font: ("Arial", "Segoe UI", "Tahoma"), size: 9.5pt, fill: body-gray)

// --- TOP BANNER & NOTCH ---
#stack(
  dir: ttb,
  rect(width: 100%, height: 26pt, fill: slate),
  // Notch is placed exactly at 130pt (110pt column + 20pt gutter)
  place(top + left, dx: 130pt, dy: -0.25pt)[#polygon(fill: slate, (0pt, 0pt), (0pt, 16pt), (16pt, 0pt))]
)
#v(20pt)

// --- COMPONENTS ---
// Grid with 0pt gutter to ensure thick and thin lines touch perfectly
// --- SECTION HEADER COMPONENT ---
#let section_header(title) = {
  block(width: 100%, sticky: true)[
    #v(12pt)
    #grid(
      columns: (110pt, 1fr),
      gutter: 0pt, 
      rect(width: 100%, height: 3.5pt, fill: slate),
      stack(v(3.25pt), line(length: 100%, stroke: 0.5pt + slate))
    )
    #v(6pt)
    #text(weight: "bold", size: 9pt, tracking: 0.5pt, fill: rgb("#000"))[#upper(title)]
    #v(8pt)
  ]
}

// --- HEADER ---
#grid(
  columns: (110pt, 1fr),
  gutter: 20pt,
  align(left)[
    #v(15.5pt)
    #let pic = profile.at("picture", default: "profile.jpg")
    #if pic != "" and pic != "profile.jpg" {
      box(inset: 0pt)[
        #image(pic, width: 100pt, height: 130pt, fit: "cover")
      ]
    }
  ],
  pad(top: 0pt)[
    #text(fill: slate, size: 28pt, weight: "bold", tracking: 1pt)[#upper(safe(profile.at("name", default: "")))]
    
    // Subtitle (Optional, renders if present)
    #let title = safe(meta.at("aspirational_title", default: ""))
    #if title != "" {
      v(4pt)
      text(size: 13pt, fill: body-gray)[#title]
    }
    #v(14pt)
    
    #set text(size: 9.5pt)
    #stack(
      spacing: 8pt,
      grid(columns: (14pt, 1fr), gutter: 6pt, align(horizon, loc_icon), align(horizon)[#safe(contact.at("location", default: "Global"))]),
      grid(columns: (14pt, 1fr), gutter: 6pt, align(horizon, phone_icon), align(horizon)[#safe(contact.at("phone", default: ""))]),
      grid(columns: (14pt, 1fr), gutter: 6pt, align(horizon, mail_icon), align(horizon)[#safe(contact.at("email", default: ""))])
    )
  ]
)

// --- SUMMARY ---
#let summary = safe(profile.at("summary", default: ""))
#if summary != "" {
  section_header("Summary")
  grid(
    columns: (110pt, 1fr),
    gutter: 20pt,[],
    par(leading: 0.65em)[#summary]
  )
}

// --- SKILLS (Flattened for 2-Column Grid) ---
#let all_skills_flat = ()
#for cat in cv.at("skills", default: ()) {
  for s in cat.at("skills", default: ()) {
    if type(s) == str and s != "" {
      all_skills_flat.push(s)
    }
  }
}

#if all_skills_flat.len() > 0 {
  section_header("Skills")
  grid(
    columns: (110pt, 1fr),
    gutter: 20pt,[],
    grid(
      columns: (1fr, 1fr),
      gutter: 10pt,
      ..for s in all_skills_flat {
        (stack(dir: ltr, spacing: 5pt, text(fill: slate)[•], s),)
      }
    )
  )
}

// --- EXPERIENCE ---
#let exps = cv.at("experiences", default: ())
#if exps.len() > 0 {
  section_header("Experience")
  
  for (i, exp) in exps.enumerate() {
    grid(
      columns: (110pt, 1fr),
      gutter: 20pt,[],
      block(width: 100%)[
        #let role = safe(exp.at("role", default: ""))
        #let dates = safe(exp.at("dates", default: ""))
        #let company = safe(exp.at("company", default: ""))
        
        #text(weight: "bold", fill: rgb("#000"))[#upper(role)]
        #if dates != "" {
          text(size: 9.5pt)[, #dates]
        }
        
        #linebreak()
        #v(3pt)
        #text(weight: "bold", style: "italic")[#company]
        
        #v(6pt)
        #for bullet in exp.at("tailored_bullets", default: ()) {
          let btext = if type(bullet) == str { bullet } else { safe(bullet.at("text", default: "")) }
          if btext != "" {
            grid(
              columns: (10pt, 1fr),
              gutter: 2pt,
              text(fill: body-gray)[•],
              par(leading: 0.5em)[#text(size: 9.5pt)[#btext]]
            )
            v(3pt)
          }
        }
        
        #if i < exps.len() - 1 {
          v(8pt)
          line(length: 100%, stroke: (paint: line-gray, thickness: 0.5pt, dash: "dashed"))
          v(8pt)
        }
      ]
    )
  }
}

// --- EDUCATION ---
#let edus = profile.at("education", default: ())
#if edus.len() > 0 {
  section_header("Education and Training")
  for edu in edus {
    grid(
      columns: (110pt, 1fr),
      gutter: 20pt,[],
      block(width: 100%, breakable: false, below: 8pt)[
        #let school = safe(edu.at("School", default: ""))
        #let dates = safe(edu.at("dates", default: ""))
        #let major = safe(edu.at("Major", default: ""))
        
        #text(weight: "bold", fill: rgb("#000"))[#school]
        #if dates != "" {
          text(style: "italic")[, #dates]
        }
        #linebreak()
        #v(3pt)
        #text(weight: "bold")[#major]
      ]
    )
  }
}

// --- LANGUAGES ---
#let langs = profile.at("languages", default: ())
#if langs.len() > 0 {
  section_header("Languages")
  grid(
    columns: (110pt, 1fr),
    gutter: 20pt,[],
    grid(
      columns: (1fr, 1fr),
      gutter: 20pt,
      ..for lang in langs {
        (
          stack(
            spacing: 6pt,
            text(weight: "bold")[#safe(lang)],
            rect(width: 100%, height: 3pt, fill: light-gray, stroke: none),
            place(top + left)[
               rect(width: 70%, height: 3pt, fill: slate, stroke: none)
            ]
          ),
        )
      }
    )
  )
}