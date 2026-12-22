// Safety signs: equipment (PPE), actions and hazards. Each product or machine can tick the equipment
// needed: p.ppe = ["glasses", "gloves", ...] plus optional free text p.ppeo.
// The pictograms (white on a blue circle, like mandatory safety signs) are
// drawn here as SVG (k = key in the data, n = name, a = more search words): shown on the page, and turned into PNG for the PDF.
const PPE_BLUE = "#1f5aa6";
// Parts used by more than one sign: a glove, a shoe, and a small round mark
// in the lower right corner that says what kind it is.
const PPE_GLOVE = `<rect x="31" y="22" width="8" height="34" rx="4"/><rect x="40.5" y="17" width="8" height="38" rx="4"/><rect x="50" y="18" width="8" height="38" rx="4"/><rect x="59.5" y="24" width="8" height="32" rx="4"/><rect x="31" y="44" width="36.5" height="30" rx="8"/><rect x="62" y="44" width="9" height="24" rx="4.5" transform="rotate(35 66 56)"/><rect x="33" y="76" width="33" height="10" rx="2"/>`;
const PPE_SHOE = `<path d="M29 22h23v33l19 8c8 3 11 7 11 13v2H29z"/><rect x="27" y="81" width="57" height="7" rx="2"/>`;
const PPE_GLASSES = `<rect x="17" y="40" width="29" height="21" rx="9"/><rect x="54" y="40" width="29" height="21" rx="9"/><path d="M45 47q5-6 10 0" fill="none" stroke="#fff" stroke-width="5"/><path d="M18 45L10 40M82 45L90 40" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`;
const PPE_SUIT = `<path d="M40 13h20l15 9 6 33-10 2-5-20v50H53V60h-6v27H34V37l-5 20-10-2 6-33z"/><path d="M50 15v40" stroke="${PPE_BLUE}" stroke-width="3"/><path d="M34 52h32" stroke="${PPE_BLUE}" stroke-width="3"/>`;
const ppeMark = (base, mark) =>
  `<g transform="translate(-3 -1) scale(.9)">${base}</g><circle cx="69" cy="67" r="17" stroke="${PPE_BLUE}" stroke-width="4"/><g fill="${PPE_BLUE}" transform="translate(9 8.5) scale(.835)">${mark}</g>`;
const PPE = [
  {
    k: "glasses",
    n: "Safety glasses",
    svg: PPE_GLASSES,
  },
  {
    k: "gloves",
    n: "Gloves",
    svg: PPE_GLOVE,
  },
  {
    k: "ear",
    n: "Ear protection",
    svg: `<path d="M27 58V48a23 23 0 0 1 46 0v10" fill="none" stroke="#fff" stroke-width="7"/><rect x="17" y="50" width="17" height="28" rx="7"/><rect x="66" y="50" width="17" height="28" rx="7"/>`,
  },
  {
    k: "shoes",
    n: "Safety shoes",
    svg: PPE_SHOE,
  },
  {
    k: "helmet",
    n: "Hard hat",
    svg: `<path d="M23 63a27 27 0 0 1 54 0z"/><rect x="45" y="30" width="10" height="20" rx="3" fill="${PPE_BLUE}"/><rect x="14" y="64" width="72" height="9" rx="4.5"/>`,
  },
  {
    k: "vest",
    n: "Hi-vis vest",
    svg: `<path d="M35 18h9l6 19 6-19h9l11 13-2 53H26l-2-53z"/><rect x="25" y="55" width="50" height="5" fill="${PPE_BLUE}"/><rect x="25" y="67" width="50" height="5" fill="${PPE_BLUE}"/><path d="M50 37v47" stroke="${PPE_BLUE}" stroke-width="3"/>`,
  },
  {
    k: "face",
    n: "Face shield",
    svg: `<rect x="25" y="20" width="50" height="10" rx="4"/><path d="M24 33h52l-5 42c-14 9-28 9-42 0z" opacity=".9"/><path d="M36 50h28" stroke="${PPE_BLUE}" stroke-width="4" stroke-linecap="round"/>`,
  },
  {
    k: "mask",
    n: "Dust mask",
    svg: `<path d="M27 47c15-14 31-14 46 0l-4 21c-12 15-26 15-38 0z"/><path d="M28 50L13 42M72 50l15-8M30 62l-15 6M70 62l15 6" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="50" cy="60" r="7" fill="${PPE_BLUE}"/>`,
  },
  {
    k: "cutgloves",
    n: "Cut-resistant gloves",
    a: "knife",
    svg: ppeMark(
      PPE_GLOVE,
      `<path d="M60 77l17-19c3 5 2 10-2 14l-6 6z"/><path d="M61 79l6 5" stroke="${PPE_BLUE}" stroke-width="4" stroke-linecap="round"/>`,
    ),
  },
  {
    k: "heatgloves",
    n: "Heat-resistant gloves",
    a: "hot",
    svg: ppeMark(
      PPE_GLOVE,
      `<path d="M72 56c2 6 10 10 10 18a10 10 0 0 1-20 0c0-4 2-6 4-9 1 3 2 4 4 4 1-4 0-8 2-13z"/>`,
    ),
  },
  {
    k: "chemgloves",
    n: "Chemical-resistant gloves",
    a: "acid",
    svg: ppeMark(
      PPE_GLOVE,
      `<path d="M72 56c4 7 9 11 9 17a9 9 0 0 1-18 0c0-6 5-10 9-17z"/>`,
    ),
  },
  {
    k: "sleeves",
    n: "Cut-resistant sleeves",
    a: "arm",
    svg: `<path d="M31 15h38l-5 49H36z"/><path d="M34 28h32M35 40h30" stroke="${PPE_BLUE}" stroke-width="3"/><rect x="35" y="59" width="30" height="8" rx="2" stroke="${PPE_BLUE}" stroke-width="2"/><path d="M39 69h22v9a9 9 0 0 1-9 9h-4a9 9 0 0 1-9-9z"/><path d="M60 70l8 7" stroke="#fff" stroke-width="6" stroke-linecap="round"/>`,
  },
  {
    k: "goggles",
    n: "Safety goggles",
    a: "eye",
    svg: `<path d="M8 45h16v13H8zM76 45h16v13H76z"/><path d="M29 33h42a10 10 0 0 1 10 10v14a12 12 0 0 1-12 12h-7c-6 0-6-8-12-8s-6 8-12 8h-7a12 12 0 0 1-12-12V43a10 10 0 0 1 10-10z"/><path d="M31 40h38a5 5 0 0 1 5 5v10a7 7 0 0 1-7 7h-4c-4 0-6-8-13-8s-9 8-13 8h-4a7 7 0 0 1-7-7V45a5 5 0 0 1 5-5z" fill="none" stroke="${PPE_BLUE}" stroke-width="3"/>`,
  },
  {
    k: "weldmask",
    n: "Welding mask",
    a: "weld",
    svg: `<path d="M27 27c7-11 39-11 46 0l3 32c-3 14-13 23-26 27-13-4-23-13-26-27z"/><rect x="33" y="38" width="34" height="16" rx="2" fill="${PPE_BLUE}"/><path d="M42 68h16M44 75h12" stroke="${PPE_BLUE}" stroke-width="3" stroke-linecap="round"/>`,
  },
  {
    k: "respirator",
    n: "Respirator with filters",
    a: "gas breathing",
    svg: `<path d="M34 34L20 20M66 34l14-14" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path d="M50 24c11 0 17 11 18 24l-5 26c-7 8-19 8-26 0l-5-26c1-13 7-24 18-24z"/><circle cx="28" cy="63" r="14" stroke="${PPE_BLUE}" stroke-width="3"/><circle cx="72" cy="63" r="14" stroke="${PPE_BLUE}" stroke-width="3"/><path d="M21 63h14M65 63h14M28 56v14M72 56v14" stroke="${PPE_BLUE}" stroke-width="2.5"/><circle cx="50" cy="66" r="5" fill="${PPE_BLUE}"/>`,
  },
  {
    k: "earplugs",
    n: "Ear plugs",
    a: "hearing noise",
    svg: `<path d="M33 60v8a17 17 0 0 0 34 0v-8" fill="none" stroke="#fff" stroke-width="4"/><rect x="24" y="20" width="18" height="32" rx="9"/><rect x="20" y="45" width="26" height="7" rx="3.5" stroke="${PPE_BLUE}" stroke-width="2"/><rect x="29" y="52" width="8" height="12" rx="2"/><rect x="58" y="20" width="18" height="32" rx="9"/><rect x="54" y="45" width="26" height="7" rx="3.5" stroke="${PPE_BLUE}" stroke-width="2"/><rect x="63" y="52" width="8" height="12" rx="2"/>`,
  },
  {
    k: "hairnet",
    n: "Hair net",
    a: "cap hygiene",
    svg: `<path d="M31 53h38v11a19 19 0 0 1-38 0z"/><path d="M22 50c0-40 56-40 56 0z"/><path d="M36 48c0-12 4-20 9-27M50 48V20M64 48c0-12-4-20-9-27M26 38h48M33 28h34" fill="none" stroke="${PPE_BLUE}" stroke-width="2.5"/><rect x="20" y="47" width="60" height="8" rx="4" stroke="${PPE_BLUE}" stroke-width="2"/>`,
  },
  {
    k: "bumpcap",
    n: "Bump cap",
    a: "hat head",
    svg: `<path d="M18 60c0-38 54-38 54 0z"/><circle cx="45" cy="30" r="4"/><path d="M21 63h53c9 0 15 3 16 9H21a3 3 0 0 1-3-3v-3a3 3 0 0 1 3-3z"/><path d="M45 34v25" stroke="${PPE_BLUE}" stroke-width="3"/>`,
  },
  {
    k: "apron",
    n: "Protective apron",
    svg: `<path d="M38 31c-2-20 26-20 24 0" fill="none" stroke="#fff" stroke-width="4"/><path d="M36 29h28l2 15c1 7 5 10 10 11v29H24V55c5-1 9-4 10-11z"/><rect x="38" y="60" width="24" height="14" rx="2" fill="none" stroke="${PPE_BLUE}" stroke-width="3"/><path d="M24 56l-10 5M76 56l10 5" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`,
  },
  {
    k: "coverall",
    n: "Protective clothing",
    a: "coverall overall suit",
    svg: PPE_SUIT,
  },
  {
    k: "boots",
    n: "Rubber boots",
    a: "wellington",
    svg: `<path d="M30 14h26v43l19 9c7 3 9 7 9 12v1H30z"/><path d="M30 24h26" stroke="${PPE_BLUE}" stroke-width="3"/><rect x="28" y="80" width="58" height="8" rx="2"/>`,
  },
  {
    k: "esdshoes",
    n: "Anti-static shoes",
    a: "esd",
    svg: ppeMark(PPE_SHOE, `<path d="M75 55L62 72h8l-3 14 14-18h-8z"/>`),
  },
  {
    k: "esdstrap",
    n: "Anti-static wrist strap",
    a: "esd ground",
    svg: `<ellipse cx="50" cy="31" rx="27" ry="13" fill="none" stroke="#fff" stroke-width="8"/><rect x="42" y="37" width="16" height="13" rx="3" stroke="${PPE_BLUE}" stroke-width="2"/><path d="M50 50v18" stroke="#fff" stroke-width="5"/><path d="M30 69h40M37 77h26M44 85h12" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`,
  },
  {
    k: "kneepads",
    n: "Knee pads",
    svg: `<path d="M35 12h29l3 32-4 10 2 34H41l-4-34-5-10z"/><rect x="28" y="34" width="40" height="32" rx="11" stroke="${PPE_BLUE}" stroke-width="4"/><path d="M37 45h22M37 55h22" stroke="${PPE_BLUE}" stroke-width="3" stroke-linecap="round"/>`,
  },
  {
    k: "harness",
    n: "Safety harness",
    a: "fall height",
    svg: `<circle cx="50" cy="21" r="10"/><path d="M31 34h38c5 0 8 3 9 8l4 23H71l-3-13v36H53V68h-6v20H32V52l-3 13H18l4-23c1-5 4-8 9-8z"/><path d="M37 34l26 28M63 34L37 62M32 63h36M35 63l8 22M65 63l-8 22" fill="none" stroke="${PPE_BLUE}" stroke-width="3.5"/><circle cx="50" cy="48" r="5" stroke="${PPE_BLUE}" stroke-width="3"/>`,
  },
  {
    k: "insgloves",
    n: "Electrical insulating gloves",
    a: "electric voltage",
    svg: ppeMark(PPE_GLOVE, `<path d="M75 55L62 72h8l-3 14 14-18h-8z"/>`),
  },
  {
    k: "vibgloves",
    n: "Anti-vibration gloves",
    a: "vibrating mechanical",
    svg: ppeMark(
      PPE_GLOVE,
      `<path d="M62 62q4-5 7 0t7 0 7 0M62 71q4-5 7 0t7 0 7 0M62 80q4-5 7 0t7 0 7 0" fill="none" stroke="${PPE_BLUE}" stroke-width="3.5"/>`,
    ),
  },
  {
    k: "coldgloves",
    n: "Cold-resistant gloves",
    a: "freezer winter",
    svg: ppeMark(
      PPE_GLOVE,
      `<path d="M72 57v26M61 63.5l22 13M61 76.5l22-13" stroke="${PPE_BLUE}" stroke-width="4" stroke-linecap="round"/>`,
    ),
  },
  {
    k: "dispgloves",
    n: "Disposable gloves",
    a: "nitrile latex hygiene",
    svg: ppeMark(
      PPE_GLOVE,
      `<path d="M68 63l6-4v23" fill="none" stroke="${PPE_BLUE}" stroke-width="5"/>`,
    ),
  },
  {
    k: "laserglasses",
    n: "Laser safety glasses",
    a: "eye",
    svg: ppeMark(
      PPE_GLASSES,
      `<circle cx="72" cy="70" r="4.5"/><path d="M72 56v8M72 76v8M58 70h8M78 70h8M62 60l5 5M77 75l5 5M82 60l-5 5M67 75l-5 5" stroke="${PPE_BLUE}" stroke-width="2.5"/>`,
    ),
  },
  {
    k: "airsupply",
    n: "Breathing apparatus",
    a: "supplied air tank confined space",
    svg: `<path d="M22 30c0-20 36-20 36 0v18c0 12-8 20-18 20s-18-8-18-20z"/><path d="M28 31c0-11 24-11 24 0v8c-6 6-18 6-24 0z" fill="${PPE_BLUE}"/><circle cx="40" cy="56" r="6" fill="${PPE_BLUE}"/><path d="M40 67c0 18 14 18 24 10" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="5"/><rect x="64" y="36" width="18" height="46" rx="8"/><rect x="69" y="27" width="8" height="8" rx="2"/><path d="M64 50h18M64 68h18" stroke="${PPE_BLUE}" stroke-width="3"/>`,
  },
  {
    k: "beardnet",
    n: "Beard net",
    a: "hygiene food",
    svg: `<path d="M30 38c0-28 40-28 40 0v18H30z"/><circle cx="42" cy="39" r="3" fill="${PPE_BLUE}"/><circle cx="58" cy="39" r="3" fill="${PPE_BLUE}"/><path d="M27 50h46v8c0 15-10 26-23 26S27 73 27 58z" stroke="${PPE_BLUE}" stroke-width="2.5"/><path d="M39 51v29M50 51v32M61 51v29M28 61h44M32 72h36" fill="none" stroke="${PPE_BLUE}" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5"/>`,
  },
  {
    k: "flameclothes",
    n: "Flame-resistant clothing",
    a: "fire hot welding arc flash",
    svg: ppeMark(
      PPE_SUIT,
      `<path d="M72 56c2 6 10 10 10 18a10 10 0 0 1-20 0c0-4 2-6 4-9 1 3 2 4 4 4 1-4 0-8 2-13z"/>`,
    ),
  },
  {
    k: "esdclothes",
    n: "Anti-static clothing",
    a: "esd",
    svg: ppeMark(PPE_SUIT, `<path d="M75 55L62 72h8l-3 14 14-18h-8z"/>`),
  },
  {
    k: "chemsuit",
    n: "Chemical protective suit",
    a: "acid",
    svg: ppeMark(
      PPE_SUIT,
      `<path d="M72 56c4 7 9 11 9 17a9 9 0 0 1-18 0c0-6 5-10 9-17z"/>`,
    ),
  },
  {
    k: "footguard",
    n: "Foot guards",
    a: "metatarsal crush mechanical toe",
    svg: ppeMark(PPE_SHOE, `<path d="M61 58h22v10H61zM72 86l-9-13h18z"/>`),
  },
  {
    k: "gasdet",
    n: "Gas detector",
    a: "co monitor confined space",
    svg: `<rect x="31" y="24" width="38" height="56" rx="7"/><rect x="38" y="32" width="24" height="17" rx="2" fill="${PPE_BLUE}"/><path d="M42 44l5-6 4 4 6-6" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/><circle cx="42" cy="59" r="3.5" fill="${PPE_BLUE}"/><circle cx="58" cy="59" r="3.5" fill="${PPE_BLUE}"/><path d="M41 70h18" fill="none" stroke="${PPE_BLUE}" stroke-linecap="round" stroke-linejoin="round" stroke-width="4"/><path d="M23 34c-5 9-5 19 0 28M77 34c5 9 5 19 0 28" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="4"/>`,
  },
  // What must be done (blue)
  {
    k: "m_lockout",
    n: "Lock out the power",
    a: "electrical isolate loto tagout disconnect",
    g: "do",
    svg: `<path d="M36 46V34a14 14 0 0 1 28 0v12" fill="none" stroke="#fff" stroke-width="7"/><rect x="27" y="45" width="46" height="36" rx="5"/><path d="M52 49L42 64h8l-3 13 12-17h-8z" fill="${PPE_BLUE}"/>`,
  },
  {
    k: "m_earth",
    n: "Connect to earth",
    a: "electrical ground static",
    g: "do",
    svg: `<path d="M50 18v34" stroke="#fff" stroke-width="6"/><path d="M24 52h52M33 65h34M42 78h16" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="7"/>`,
  },
  {
    k: "m_guard",
    n: "Keep the guards closed",
    a: "mechanical machine cover",
    g: "do",
    svg: `<rect x="21" y="24" width="58" height="52" rx="4"/><rect x="28" y="31" width="44" height="38" fill="${PPE_BLUE}"/><path d="M39 31v38M50 31v38M61 31v38M28 43.5h44M28 56.5h44" stroke="#fff" stroke-width="3"/><path d="M16 34h7M16 66h7" stroke="#fff" stroke-width="7"/>`,
  },
  {
    k: "m_read",
    n: "Read the instructions",
    a: "manual book",
    g: "do",
    svg: `<circle cx="50" cy="24" r="10"/><path d="M24 45c10-3 19-2 26 4 7-6 16-7 26-4v31c-10-3-19-2-26 4-7-6-16-7-26-4z"/><path d="M50 50v28M31 54c5-1 9 0 13 2M31 64c5-1 9 0 13 2M69 54c-5-1-9 0-13 2M69 64c-5-1-9 0-13 2" fill="none" stroke="${PPE_BLUE}" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5"/>`,
  },
  {
    k: "m_wash",
    n: "Wash your hands",
    a: "hygiene",
    g: "do",
    svg: `<path d="M22 24h34a10 10 0 0 1 10 10v7H55v-5H22z"/><path d="M60 46v6M54 49v5M66 49v5" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3.5"/><path d="M20 62l14-3 18 2c5 1 5 7 0 7H42h14l19-7c6-1 8 5 3 8L58 80H36l-16-3z"/><path d="M41 68h14" fill="none" stroke="${PPE_BLUE}" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5"/>`,
  },
  {
    k: "m_hair",
    n: "Tie back long hair",
    a: "mechanical entanglement",
    g: "do",
    svg: `<path d="M34 40c0-24 36-24 36 0v13c0 12-8 20-18 20s-18-8-18-20z"/><path d="M68 28c14-2 17 10 15 22-1 10-3 16-8 22-4-8-1-16-2-26-1-6-3-9-7-12z" stroke="${PPE_BLUE}" stroke-width="2.5"/><path d="M34 44c14 0 24-5 30-13" fill="none" stroke="${PPE_BLUE}" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/><path d="M28 87c2-12 12-13 24-13s20 1 22 13z"/>`,
  },
  {
    k: "m_jewel",
    n: "Remove rings and jewellery",
    a: "mechanical watch loose",
    g: "do",
    svg: `<circle cx="42" cy="59" r="19" fill="none" stroke="#fff" stroke-width="7"/><path d="M34 21h16l7 8-15 14-15-14z" stroke="${PPE_BLUE}" stroke-width="2.5"/><path d="M65 58h21M78 49l9 9-9 9" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="6"/>`,
  },
  {
    k: "m_lift",
    n: "Use a lifting aid",
    a: "crane hoist heavy",
    g: "do",
    svg: `<path d="M50 13v13" stroke="#fff" stroke-width="6"/><path d="M50 27v6c10 3 10 15 0 15-5 0-8-3-8-7" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="6"/><path d="M50 50L31 62M50 50l19 12" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="4"/><rect x="25" y="61" width="50" height="22" rx="2"/>`,
  },
  {
    k: "m_rail",
    n: "Use the handrail",
    a: "stairs height fall",
    g: "do",
    svg: `<circle cx="41" cy="22" r="8"/><path d="M35 33h12l5 12 13 3-2 7-17-4-1-3v15l8 18-8 3-9-18-7 16-8-3 8-20z"/><path d="M58 47L82 70" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="5"/><path d="M62 84V70M74 84V66M18 87h64" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="4"/>`,
  },
  // Hazards (yellow triangles)
  {
    k: "w_general",
    n: "General warning",
    a: "danger caution",
    g: "haz",
    svg: `<path d="M46 37h8l-2 26h-4z"/><circle cx="50" cy="72" r="5"/>`,
  },
  {
    k: "w_elec",
    n: "Electrical hazard",
    a: "electric voltage shock",
    g: "haz",
    svg: `<path d="M54 34L38 60h10l-5 21 19-28H51z"/>`,
  },
  {
    k: "w_height",
    n: "Fall from height",
    a: "ladder edge platform",
    g: "haz",
    svg: `<path d="M22 80h20V56h-9" fill="none" stroke="#111" stroke-linecap="round" stroke-linejoin="round" stroke-width="5"/><circle cx="49" cy="42" r="5"/><path d="M52 49l5 12 10 4M55 53l8-5M57 61l-6 8M59 62l3 12" fill="none" stroke="#111" stroke-linecap="round" stroke-linejoin="round" stroke-width="5"/>`,
  },
  {
    k: "w_mech",
    n: "Moving machine parts",
    a: "mechanical gears",
    g: "haz",
    svg: `<g fill="none" stroke="#111"><circle cx="43" cy="65" r="9" stroke-width="6"/><circle cx="43" cy="65" r="13.5" stroke-width="5" stroke-dasharray="5.3 5.3"/><circle cx="60" cy="50" r="5" stroke-width="5"/><circle cx="60" cy="50" r="9" stroke-width="4" stroke-dasharray="4.7 4.7"/></g>`,
  },
  {
    k: "w_crush",
    n: "Crushing of hands",
    a: "mechanical press pinch",
    g: "haz",
    svg: `<rect x="34" y="42" width="32" height="8"/><path d="M50 32v8M45 36l5 5 5-5" fill="none" stroke="#111" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/><path d="M27 60h24c6 0 6 5 0 5h12c5 0 5 5 0 5H40c-6 0-8-2-13-2z"/><rect x="22" y="74" width="56" height="7"/>`,
  },
  {
    k: "w_roll",
    n: "Entanglement in rollers",
    a: "mechanical pull in nip belt",
    g: "haz",
    svg: `<circle cx="58" cy="50" r="8.5" fill="none" stroke="#111" stroke-width="5"/><circle cx="58" cy="72" r="8.5" fill="none" stroke="#111" stroke-width="5"/><path d="M24 70l8-10 20-1c4 0 4 5 0 5l-8 1-6 8z"/>`,
  },
  {
    k: "w_cut",
    n: "Sharp edges",
    a: "mechanical blade knife",
    g: "haz",
    svg: `<path d="M31 72l27-31c6 6 6 14 0 20L45 73z"/><path d="M27 80h46" fill="none" stroke="#111" stroke-linecap="round" stroke-linejoin="round" stroke-width="4"/><path d="M66 56l4 7M64 66l7 5" fill="none" stroke="#111" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/>`,
  },
  {
    k: "w_auto",
    n: "Automatic start-up",
    a: "mechanical robot start",
    g: "haz",
    svg: `<path d="M62 47a17 17 0 1 0 5 13" fill="none" stroke="#111" stroke-linecap="round" stroke-linejoin="round" stroke-width="5"/><path d="M57 50l12 2 0-13z"/><path d="M46 53l13 8-13 8z"/>`,
  },
  {
    k: "w_robot",
    n: "Robot in motion",
    a: "mechanical arm",
    g: "haz",
    svg: `<path d="M36 78V64l10-18 16 8" fill="none" stroke="#111" stroke-linecap="round" stroke-linejoin="round" stroke-width="6"/><rect x="26" y="75" width="22" height="7"/><circle cx="46" cy="46" r="5"/><path d="M61 47l7 3-1 5M59 58l5 5 5-3" fill="none" stroke="#111" stroke-linecap="round" stroke-linejoin="round" stroke-width="3.5"/>`,
  },
  {
    k: "w_hot",
    n: "Hot surface",
    a: "burn heat",
    g: "haz",
    svg: `<path d="M37 68c-6-7 6-11 0-19M50 68c-7-8 7-17 0-27M63 68c-6-7 6-11 0-19" fill="none" stroke="#111" stroke-linecap="round" stroke-linejoin="round" stroke-width="4.5"/><rect x="26" y="74" width="48" height="6"/>`,
  },
  {
    k: "w_press",
    n: "Pressurised system",
    a: "air hydraulic gas cylinder",
    g: "haz",
    svg: `<circle cx="50" cy="59" r="16" fill="none" stroke="#111" stroke-width="5"/><path d="M50 60l8-8" fill="none" stroke="#111" stroke-linecap="round" stroke-linejoin="round" stroke-width="4"/><circle cx="50" cy="60" r="3.5"/><rect x="46" y="75" width="8" height="7"/>`,
  },
  {
    k: "w_load",
    n: "Suspended loads",
    a: "crane overhead height",
    g: "haz",
    svg: `<path d="M50 32v8c6 2 6 9 0 9-3 0-5-2-5-4M50 50l-13 11M50 50l13 11" fill="none" stroke="#111" stroke-linecap="round" stroke-linejoin="round" stroke-width="3.5"/><rect x="32" y="61" width="36" height="18"/>`,
  },
  {
    k: "w_fork",
    n: "Forklift traffic",
    a: "truck vehicle",
    g: "haz",
    svg: `<path d="M30 70V52h7l5-10h13v28z"/><path d="M41 53l3-7h7v7z" fill="#ffcc00"/><path d="M60 40v36h14" fill="none" stroke="#111" stroke-linecap="round" stroke-linejoin="round" stroke-width="4"/><circle cx="37" cy="75" r="6" stroke="#ffcc00" stroke-width="2"/><circle cx="52" cy="75" r="6" stroke="#ffcc00" stroke-width="2"/>`,
  },
  {
    k: "w_heavy",
    n: "Heavy load",
    a: "lifting back weight",
    g: "haz",
    svg: `<circle cx="50" cy="44" r="6" fill="none" stroke="#111" stroke-width="4"/><path d="M38 51h24l8 29H30z"/><text x="50" y="73" font-family="Arial,Helvetica,sans-serif" font-size="16" font-weight="700" text-anchor="middle" fill="#ffcc00">kg</text>`,
  },
  {
    k: "w_slip",
    n: "Slippery floor",
    a: "wet oil fall",
    g: "haz",
    svg: `<circle cx="59" cy="40" r="5"/><path d="M56 47l-7 12 11 6 7 9M49 59l-10 8-10-3M55 49l-11-1M57 50l9 6" fill="none" stroke="#111" stroke-linecap="round" stroke-linejoin="round" stroke-width="5"/><path d="M24 80h52" fill="none" stroke="#111" stroke-linecap="round" stroke-linejoin="round" stroke-width="4"/>`,
  },
  {
    k: "w_trip",
    n: "Trip hazard",
    a: "obstacle fall",
    g: "haz",
    svg: `<circle cx="59" cy="41" r="5"/><path d="M55 48l-7 13 10 7-1 9M48 61l-13 5M57 49l10 7" fill="none" stroke="#111" stroke-linecap="round" stroke-linejoin="round" stroke-width="5"/><rect x="24" y="70" width="12" height="10"/><path d="M24 81h52" fill="none" stroke="#111" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/>`,
  },
  {
    k: "w_noise",
    n: "Loud noise",
    a: "hearing ear",
    g: "haz",
    svg: `<path d="M30 55h9l12-11v32L39 65h-9z"/><path d="M57 53c4 4 4 10 0 14M63 48c7 7 7 17 0 24" fill="none" stroke="#111" stroke-linecap="round" stroke-linejoin="round" stroke-width="4"/>`,
  },
  {
    k: "w_chem",
    n: "Corrosive substance",
    a: "acid chemical",
    g: "haz",
    svg: `<path d="M33 45l15 5M54 50l15-5" fill="none" stroke="#111" stroke-linecap="round" stroke-linejoin="round" stroke-width="6"/><path d="M46 54c2 4 4 5 4 7a4 4 0 0 1-8 0c0-2 2-3 4-7zM58 54c2 4 4 5 4 7a4 4 0 0 1-8 0c0-2 2-3 4-7z"/><path d="M27 72h11c2 6 7 6 9 0h26v9H27z"/>`,
  },
  {
    k: "w_toxic",
    n: "Toxic substance",
    a: "poison chemical skull",
    g: "haz",
    svg: `<path d="M50 37c10 0 15 7 15 14 0 5-2 8-5 10v6H40v-6c-3-2-5-5-5-10 0-7 5-14 15-14z"/><circle cx="44" cy="52" r="4" fill="#ffcc00"/><circle cx="56" cy="52" r="4" fill="#ffcc00"/><path d="M46 67v-5M50 67v-5M54 67v-5" stroke="#ffcc00" stroke-width="1.8"/><path d="M33 72l34 9M67 72l-34 9" fill="none" stroke="#111" stroke-linecap="round" stroke-linejoin="round" stroke-width="4.5"/>`,
  },
  {
    k: "w_flam",
    n: "Flammable material",
    a: "fire",
    g: "haz",
    svg: `<path d="M51 34c3 11 14 15 14 27 0 9-7 14-15 14s-15-5-15-14c0-6 4-9 6-14 2 4 3 6 6 7 3-6 1-13 4-20z"/><rect x="30" y="77" width="40" height="5"/>`,
  },
  {
    k: "w_expl",
    n: "Explosive atmosphere",
    a: "atex gas dust ex",
    g: "haz",
    svg: `<text x="50" y="76" font-family="Arial,Helvetica,sans-serif" font-size="32" font-weight="700" text-anchor="middle">Ex</text>`,
  },
  {
    k: "w_laser",
    n: "Laser beam",
    a: "light radiation",
    g: "haz",
    svg: `<circle cx="44" cy="61" r="6"/><path d="M44 61h30M44 45v32M30 53l28 16M30 69l28-16M28 61h16" fill="none" stroke="#111" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/>`,
  },
  {
    k: "w_magnet",
    n: "Strong magnetic field",
    a: "pacemaker",
    g: "haz",
    svg: `<path d="M35 46v14a15 15 0 0 0 30 0V46" fill="none" stroke="#111" stroke-width="9"/><path d="M29 52h12M59 52h12" stroke="#ffcc00" stroke-width="2.5"/>`,
  },
];
const PPE_BY_KEY = Object.fromEntries(PPE.map((x) => [x.k, x]));

// Signs to suggest for each hazard. "a|b": either one is enough. No gloves for
// turning parts and rollers: they can be pulled in.
const PPE_HINTS = {
  w_elec: ["m_lockout", "insgloves"],
  w_height: ["harness", "helmet"],
  w_mech: ["m_guard", "m_hair", "m_jewel"],
  w_crush: ["m_lockout", "m_guard"],
  w_roll: ["m_guard", "m_hair", "m_jewel"],
  w_cut: ["cutgloves", "sleeves"],
  w_auto: ["m_lockout", "m_guard"],
  w_robot: ["m_lockout", "m_guard"],
  w_hot: ["heatgloves"],
  w_press: ["glasses|goggles|face"],
  w_load: ["helmet", "shoes"],
  w_fork: ["vest", "shoes"],
  w_heavy: ["m_lift", "shoes"],
  w_slip: ["shoes|boots"],
  w_trip: ["shoes|boots"],
  w_noise: ["ear|earplugs"],
  w_chem: ["chemgloves", "goggles|face", "apron|chemsuit"],
  w_toxic: ["respirator|airsupply", "chemgloves", "m_wash"],
  w_flam: ["flameclothes"],
  w_expl: ["esdshoes", "esdclothes", "gasdet"],
  w_laser: ["laserglasses"],
  w_magnet: ["m_jewel"],
};
// The suggested signs that are not ticked yet, in the fixed order.
function ppeHints(p) {
  const on = new Set(p.ppe || []),
    out = new Set();
  for (const k of on)
    for (const h of PPE_HINTS[k] || []) {
      const any = h.split("|");
      if (!any.some((x) => on.has(x))) any.forEach((x) => out.add(x));
    }
  return PPE.filter((x) => out.has(x.k));
}

// The ticked equipment of an item, in the fixed order above.
const ppeOf = (p) => PPE.filter((x) => (p.ppe || []).includes(x.k));

// Groups on the page and in the PDF: [g, name on the page, heading in the PDF].
const PPE_GROUPS = [
  ["", "Must wear", "Safety equipment required"],
  ["do", "Must do", "Safety actions required"],
  ["haz", "Hazards", "Hazards"],
];
const ppeSvg = (x) =>
  x.g == "haz"
    ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M50 12L94 87H6z" fill="#ffcc00" stroke="#111" stroke-width="7" stroke-linejoin="round"/><g fill="#111" transform="translate(7.5 9) scale(.85)">${x.svg}</g></svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="49" fill="${PPE_BLUE}"/><g fill="#fff">${x.svg}</g></svg>`;

// "Safety equipment" section on the product/machine page: a search box and a
// list that scrolls in its own box. PPQ = search text.
let PPQ = "";
const ppeHit = (x, q) =>
  `${x.n} ${x.a || ""}`.toLowerCase().includes(q.trim().toLowerCase());
function ppeHtml(p) {
  const on = new Set(p.ppe || []),
    ticked = ppeOf(p),
    hints = ppeHints(p);
  return (
    `<p class="m">Tick what must be worn or done, and the hazards. They print as safety signs at the top of the PDF.</p>${sbox(`<input type="search" data-ppq="1" value="${esc(PPQ)}" placeholder="Search signs, e.g. electrical" aria-label="Search safety signs">`, "ppq")}<div class="ppe" tabindex="-1">` +
    PPE_GROUPS.map(([g, name]) => {
      const list = PPE.filter((x) => (x.g || "") == g);
      return (
        `<h3 data-ppg="${g}"${list.some((x) => ppeHit(x, PPQ)) ? "" : " hidden"}>${name}</h3>` +
        list
          .map(
            (x) =>
              `<label class="pp${on.has(x.k) ? " on" : ""}"${ppeHit(x, PPQ) ? "" : " hidden"}><input type="checkbox" data-ppe="${x.k}"${on.has(x.k) ? " checked" : ""}>${ppeSvg(x)}<span>${x.n}</span></label>`,
          )
          .join("")
      );
    }).join("") +
    `</div><p class="m" id="ppenone"${PPE.some((x) => ppeHit(x, PPQ)) ? " hidden" : ""}>Nothing matches. Type it under "Other safety equipment".</p>` +
    (ticked.length
      ? `<p class="m">Ticked: ${ticked.map((x) => x.n).join(", ")}</p>`
      : "") +
    (hints.length
      ? `<div class="pphint"><p class="m">Suggested for the hazards you ticked. Select the ones that apply:</p>${hints.map((x) => `<button type="button" class="b2" data-a="ppeAdd" data-k="${x.k}">${ppeSvg(x)}<span>＋ ${x.n}</span></button>`).join("")}</div>`
      : "") +
    `<label class="f">Other safety equipment (optional)<input data-f="ppeo" value="${esc(p.ppeo || "")}" placeholder="e.g. Respirator type, extra clothing"></label>`
  );
}
// Typing in the search box: hide what does not match, without a redraw.
function ppeSearch(q) {
  PPQ = q;
  $(".ppe").scrollTop = 0;
  PPE.forEach(
    (x) => ($(`[data-ppe="${x.k}"]`).closest("label").hidden = !ppeHit(x, q)),
  );
  PPE_GROUPS.forEach(
    ([g]) =>
      ($(`[data-ppg="${g}"]`).hidden = !PPE.some(
        (x) => (x.g || "") == g && ppeHit(x, q),
      )),
  );
  $("#ppenone").hidden = PPE.some((x) => ppeHit(x, q));
}

// PNG copies of the pictograms for the PDF (jsPDF cannot draw SVG).
// Resolves null if the browser cannot convert it; the PDF then draws a plain
// circle with the name underneath.
const PPE_PNG = new Map();
function ppePng(x) {
  if (!PPE_PNG.has(x.k))
    PPE_PNG.set(
      x.k,
      new Promise((res) => {
        const i = new Image();
        i.onload = () => {
          try {
            const c = document.createElement("canvas");
            c.width = c.height = 300;
            c.getContext("2d").drawImage(i, 0, 0, 300, 300);
            res(c.toDataURL("image/png"));
          } catch (e) {
            res(null);
          }
        };
        i.onerror = () => res(null);
        i.src =
          "data:image/svg+xml;charset=utf-8," + encodeURIComponent(ppeSvg(x));
      }),
    );
  return PPE_PNG.get(x.k);
}
