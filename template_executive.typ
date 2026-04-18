#let cv_data = json("tailored_cv.json")
#let master_data = json("Master_Profile.json")

#set page(margin: (x: 1.5cm, y: 1.5cm))
#set text(font: "Arial", size: 10pt, lang: "en")

// --- HEADER (Centered) ---
#align(center)[
  #text(size: 24pt, weight: "bold")[#master_data.personal_info.name]
  #v(2pt)
  #text(size: 11pt, fill: rgb("555555"))[
    #master_data.personal_info.contact.email |
    #master_data.personal_info.contact.linkedin |
    
  ]
]
#v(10pt)
#line(length: 100%, stroke: 0.5pt + gray)
#v(10pt)

// --- SKILLS (Horizontal List) ---
#text(size: 14pt, weight: "bold")[Core Competencies]
#v(5pt)
#for cat in master_data.master_skills {
  [*#cat.category*: #cat.skills.join(" • ")]
  parbreak()
}

#v(15pt)

// --- EDUCATION (Static Render) ---
#let education_list = master_data.personal_info.at("education", default: ())

#if education_list.len() > 0 [
  #v(15pt)
  #text(size: 14pt, weight: "bold")[Education]
  #v(5pt)
  
  #for edu in education_list {
    block(width: 100%, breakable: false, [
      #grid(
        columns: (1fr, auto),
        [*#edu.at("School", default: "")* | #emph(edu.at("Major", default: ""))],
        [#text(fill: luma(100))[#edu.at("dates", default: "")]]
      )
      #v(5pt)
    ])
  }
]