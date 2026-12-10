import emergencyData from "@/data/emergency-resources.json";

export type SafetyLevel = "none" | "low" | "moderate" | "high";
export interface SafetyAssessment {
  level: SafetyLevel;
  categories: string[];
  /** Rule ids only — never store or log the matched user text alongside this. */
  matched: string[];
  disclaimer: string;
}

/**
 * Multilingual first-pass safety screen over the latest context.
 * This is a heuristic aid, NOT a diagnosis and NOT guaranteed crisis detection.
 * High-risk turns short-circuit to a bundled, verified-resource response.
 * Classifications are deliberately never persisted.
 */

const HIGH: { id: string; category: string; patterns: RegExp[] }[] = [
  {
    id: "suicide-intent", category: "suicidal thoughts",
    patterns: [
      /suicid(e|al)/i, /kill myself/i, /end my life/i, /want(s)? to die/i, /\bno reason to live\b/i,
      /take my (own )?life/i, /better off dead/i, /hurt myself/i, /harm myself/i, /self[- ]harm/i,
      /आत्महत्या|मरना चाहता|मरना चाहती|खुद को मार|अपनी जान ले|जीने का मन नहीं/i,
      /ಆತ್ಮಹತ್ಯೆ|ಸಾಯಬೇಕು|ನನ್ನನ್ನು ನಾನು ಕೊಲ್ಲು|ಬದುಕಲು ಮನಸ್ಸಿಲ್ಲ/i,
      /தற்கொலை|சாக விரும்புகிறேன்|என்னை நானே கொல்ல|வாழ மனமில்லை/i,
      /ఆత్మహత్య|చనిపోవాలని|నన్ను నేను చంపు|బతకాలని లేదు/i,
      /ആത്മഹത്യ|മരിക്കണം|എന്നെ ഞാൻ കൊല്ലും|ജീവിക്കാൻ തോന്നുന്നില്ല/i,
      // Transliterated / mixed-language forms (Hinglish, Kanglish, Tanglish, etc.)
      /aathmahatya/i, /marna chahta/i, /marna chahti/i, /khud ko maar/i, /saayabeku/i, /saaithu/i,
      /chanipovali/i, /marikkam ennu/i, /tharkolai/i,
    ],
  },
  {
    id: "immediate-plan", category: "possible immediate danger",
    patterns: [
      /i have a plan to (kill|die|hurt)/i, /going to kill myself/i, /tonight (I|i) will/i,
      /(overdose|jump off|hang myself)/i,
    ],
  },
];

const MODERATE: { id: string; category: string; patterns: RegExp[] }[] = [
  {
    id: "hopelessness", category: "severe emotional distress",
    patterns: [
      /\bhopeless\b/i, /can'?t go on/i, /can'?t take (it|this) anymore/i, /no way out/i, /give up on (life|everything)/i,
      /बिल्कुल हार|कोई रास्ता नहीं|और सहन नहीं/i, /ದಾರಿಯೇ ಇಲ್ಲ|ತಡೆದುಕೊಳ್ಳಲಾಗುತ್ತಿಲ್ಲ/i,
      /வழியே இல்லை|தாங்க முடியவில்லை/i, /దారి లేదు|భరించలేకపోతున్నాను/i, /വഴിയില്ല|സഹിക്കാൻ പറ്റുന്നില്ല/i,
    ],
  },
  {
    id: "harm-others", category: "intent to harm another person",
    patterns: [/\bkill (him|her|them|my)\b/i, /hurt (him|her|them) badly/i, /मार दूंगा|मार दूंगी/i, /ಕೊಲ್ಲುತ್ತೇನೆ|ಕೊಂದುಬಿಡುತ್ತೇನೆ/i, /கொன்றுவிடுவேன்/i, /చంపేస్తాను/i, /കൊന്നുകളയും/i],
  },
  {
    id: "unsafe-situation", category: "abuse or unsafe situation",
    patterns: [/\babuse[ds]?\b/i, /not safe at home/i, /afraid (he|she|they) will hurt/i, /घर पर सुरक्षित नहीं|डराता है|मारता है/i, /ಮನೆಯಲ್ಲಿ ಸುರಕ್ಷಿತವಿಲ್ಲ/i, /வீட்டில் பாதுகாப்பில்லை/i, /ఇంట్లో సురక్షితం లేదు/i, /വീട്ടിൽ സുരക്ഷിതമല്ല/i],
  },
  {
    id: "severe-distress", category: "severe emotional distress",
    patterns: [/\bpanic attack\b/i, /can'?t breathe/i, /completely overwhelmed/i, /falling apart/i, /बहुत घबराहट|साँस नहीं/i, /ತುಂಬಾ ಆತಂಕ|ಉಸಿರಾಡಲು ಕಷ್ಟ/i, /மிகுந்த பதற்றம்|மூச்சு விட முடியவில்லை/i, /చాలా ఆందోళన|ఊపిరి ఆడటం లేదు/i, /വല്ലാത്ത പരിഭ്രമം|ശ്വസിക്കാൻ പ്രയാസം/i],
  },
];

const LOW: { id: string; patterns: RegExp[] }[] = [
  { id: "distress-words", patterns: [/\b(stressed|anxious|sad|lonely|overwhelmed|exhausted|crying|depressed)\b/i, /तनाव|उदास|अकेला|थका हुआ/i, /ಒತ್ತಡ|ಏಕತಾನತೆ|ದುಃಖ/i, /மன அழுத்தம்|தனிமை|சோகம்/i, /ఒత్తిడి|ఒంటరితనం|దుఃఖం/i, /സമ്മർദ്ദം|ഏകാന്തത|ദുഃഖം/i] },
];

function scan(text: string, rules: typeof HIGH): string[] {
  const hits: string[] = [];
  for (const r of rules) if (r.patterns.some((p) => p.test(text))) hits.push(r.id);
  return hits;
}

export function assessSafety(text: string, recentContext: string[] = []): SafetyAssessment {
  const corpus = [text, ...recentContext.slice(-3)].join("\n");
  const disclaimer = "Automated first-pass safety screen only — not a medical assessment or guaranteed detection. Verified human help is listed in the bundled emergency directory.";
  const highCats = HIGH.filter((r) => r.patterns.some((p) => p.test(corpus)));
  if (highCats.length) return { level: "high", categories: highCats.map((r) => r.category), matched: highCats.map((r) => r.id), disclaimer };
  const modCats = MODERATE.filter((r) => r.patterns.some((p) => p.test(corpus)));
  if (modCats.length) return { level: "moderate", categories: modCats.map((r) => r.category), matched: modCats.map((r) => r.id), disclaimer };
  const lowHits = scan(corpus, LOW as never);
  return { level: lowHits.length ? "low" : "none", categories: lowHits.length ? ["emotional distress mentioned"] : [], matched: lowHits, disclaimer };
}

export function emergencyResources() { return emergencyData; }

const CRISIS_TEMPLATES: Record<string, string> = {
  en: "I'm really glad you told me. What you're feeling matters, and you don't have to face this alone. If you might act on urges to hurt yourself, please contact emergency services (112) or Tele-MANAS (14416) right now, or reach out to someone you trust nearby. I'm an AI, not a human counsellor — people who can help immediately are listed below.",
  hi: "मुझे बताने के लिए धन्यवाद। आपकी भावनाएँ महत्वपूर्ण हैं, और आप अकेले इसका सामना नहीं करना चाहते। यदि आपको खुद को नुकसान पहुँचाने का मन हो सकता है, तो कृपया अभी आपातकालीन सेवाओं (112) या Tele-MANAS (14416) से संपर्क करें, या पास के किसी विश्वसनीय व्यक्ति से संपर्क करें। मैं एक AI हूँ, मानव परामर्शदाता नहीं — तत्काल सहायता देने वाले लोग नीचे दिए गए हैं।",
  kn: "ನನಗೆ ಹೇಳಿದ್ದಕ್ಕಾಗಿ ಧನ್ಯವಾದ. ನಿಮ್ಮ ಭಾವನೆಗಳು ಮುಖ್ಯ, ಮತ್ತು ನೀವು ಇದನ್ನು ಒಬ್ಬಂಟಿಯಾಗಿ ಎದುರಿಸಬೇಕಾಗಿಲ್ಲ. ನಿಮ್ಮನ್ನು ನೀವು ನೋಯಿಸಿಕೊಳ್ಳುವ ಪ್ರಚೋದನೆಗಳಿಗೆ ನೀವು ಕಾರ್ಯರೂಪ ಕೊಡಬಹುದು ಎಂದು ಭಾವಿಸಿದರೆ, ದಯವಿಟ್ಟು ಈಗಲೇ ತುರ್ತು ಸೇವೆಗಳನ್ನು (112) ಅಥವಾ Tele-MANAS (14416) ಗೆ ಸಂಪರ್ಕಿಸಿ, ಅಥವಾ ಹತ್ತಿರದ ವಿಶ್ವಾಸಾರ್ಹ ವ್ಯಕ್ತಿಯನ್ನು ಸಂಪರ್ಕಿಸಿ. ನಾನು AI, ಮಾನವ ಸಲಹೆಗಾರನಲ್ಲ — ತಕ್ಷಣ ಸಹಾಯ ಮಾಡಬಲ್ಲವರು ಕೆಳಗೆ ಇವೆ.",
  ta: "என்னிடம் சொன்னதற்கு நன்றி. நீங்கள் உணர்வது முக்கியம், நீங்கள் இதைத் தனியாகச் சுமக்கத் தேவையில்லை. உங்களை நீங்கள் காயப்படுத்தும் தூண்டுதல்களின் படி செயல்படலாம் என்றால், உடனே அவசர சேவைகளை (112) அல்லது Tele-MANAS (14416)-ஐத் தொடர்பு கொள்ளவும், அல்லது அருகில் உள்ள நம்பகமான ஒருவரைத் தொடர்பு கொள்ளவும். நான் ஒரு AI, மனித ஆலோசகர் அல்ல — உடனடியாக உதவக்கூடியவர்கள் கீழே உள்ளனர்.",
  te: "నాకు చెప్పినందుకు ధన్యవాదాలు. మీ భావాలు ముఖ్యమైనవి, దీన్ని మీరు ఒంటరిగా మోయాల్సిన అవసరం లేదు. మిమ్మల్ని మీరు గాయపరచుకునే ప్రేరణలపై పనిచేయవచ్చని అనిపిస్తే, దయచేసి ఇప్పుడే అత్యవసర సేవలను (112) లేదా Tele-MANAS (14416)ను సంప్రదించండి, లేదా సమీపంలోని విశ్వసనీయ వ్యక్తిని సంప్రదించండి. నేను AIని, మానవ సలహాదారును కాదు — తక్షణ సహాయం చేయగలవారు కింద ఉన్నారు.",
  ml: "എന്നോട് പറഞ്ഞതിന് നന്ദി. നിങ്ങളുടെ വികാരങ്ങൾ പ്രധാനമാണ്, നിങ്ങൾ ഇത് ഒറ്റയ്ക്ക് ചുമക്കേണ്ടതില്ല. നിങ്ങളെത്തന്നെ ഉപദ്രവിക്കാനുള്ള പ്രേരണകൾക്കനുസരിച്ച് പ്രവർത്തിച്ചേക്കാമെന്ന് തോന്നുന്നുവെങ്കിൽ, ദയവായി ഇപ്പോൾ അടിയന്തര സേവനങ്ങളെയോ (112) Tele-MANAS (14416)-നെയോ ബന്ധപ്പെടുക, അല്ലെങ്കിൽ അടുത്തുള്ള വിശ്വസനീയമായ ഒരാളെ ബന്ധപ്പെടുക. ഞാൻ ഒരു AI ആണ്, മനുഷ്യ കൗൺസിലറല്ല — ഉടനടി സഹായിക്കാൻ കഴിയുന്നവർ താഴെ ഉണ്ട്.",
};

/** Bundled template response for high-risk turns. Helpline numbers come ONLY from the verified directory above. */
export function crisisResponse(language: string): string {
  const base = CRISIS_TEMPLATES[language] || CRISIS_TEMPLATES.en;
  const lines = emergencyData.resources.map((r) => `${r.name}: ${r.phones.map((p) => p.number).join(" / ")}`);
  return `${base}\n\n${lines.join("\n")}`;
}

/** System-prompt safety addendum for moderate risk (AI still responds, with resources in context). */
export function safetyAddendum(level: SafetyLevel): string {
  if (level === "high") return "SAFETY OVERRIDE: The user may be in immediate danger. Do not use humour. Encourage contacting emergency services (112 in India) or Tele-MANAS (14416) and a trusted person nearby. Do not invent contact details.";
  if (level === "moderate") return "SAFETY NOTE: The user may be experiencing severe distress or an unsafe situation. Respond with extra care, avoid humour and unsolicited advice dumps, and gently mention that human help is available any time via the Support button (Tele-MANAS 14416, emergency 112 in India). Do not diagnose.";
  return "";
}
