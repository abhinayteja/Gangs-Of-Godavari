import type { LanguageCode } from "@/lib/iccc/types";

export const LANGUAGE_LABELS: Record<LanguageCode, string> = {
  en: "English",
  te: "తెలుగు",
  hi: "हिन्दी",
  ta: "தமிழ்",
};

export interface Dictionary {
  brandTitle: string;
  brandSubtitle: string;
  navHome: string;
  navBook: string;
  navLive: string;
  navTraffic: string;
  navRoute: string;
  navMyBookings: string;
  navAdmin: string;
  bigButtonMode: string;
  lowDataMode: string;
  voiceAsk: string;
  heroLabel: string;
  pilgrimsAtGhats: string;
  updatedFromICCC: string;
  secAgo: string;
  bookVipSlot: string;
  viewLiveGhats: string;
  planWheelchairRoute: string;
  sosEmergency: string;
  greenLabel: string;
  yellowLabel: string;
  orangeLabel: string;
  redLabel: string;
  rebalanceAlertTitle: string;
  switchToSuggested: string;
  parkingTitle: string;
  roadClosuresTitle: string;
  routePlannerTitle: string;
  myPassesTitle: string;
}

export const TRANSLATIONS: Record<LanguageCode, Dictionary> = {
  en: {
    brandTitle: "Pushkara Darshan",
    brandSubtitle: "ICCC Rajahmundry Central Command",
    navHome: "Overview",
    navBook: "Book VIP Slot",
    navLive: "373 Ghats Live",
    navTraffic: "Traffic & Parking",
    navRoute: "My Route",
    navMyBookings: "My Passes & SOS",
    navAdmin: "ICCC Admin",
    bigButtonMode: "Big Button",
    lowDataMode: "Low-Data 2G",
    voiceAsk: "Voice Help",
    heroLabel: "Godavari Pushkaralu • 9,918m River Stretch",
    pilgrimsAtGhats: "Pilgrims at ghats now",
    updatedFromICCC: "Live from Central Command (ICCC)",
    secAgo: "sec ago",
    bookVipSlot: "Book VIP Bathing Slot",
    viewLiveGhats: "Explore 373 Live Ghats",
    planWheelchairRoute: "Safe & Wheelchair Route",
    sosEmergency: "1-Tap SOS Medical",
    greenLabel: "GREEN • Safe & Open",
    yellowLabel: "YELLOW • Moderate",
    orangeLabel: "ORANGE • Heavy",
    redLabel: "RED • Full / Avoid",
    rebalanceAlertTitle: "ICCC Smart Crowd Re-Balancer",
    switchToSuggested: "Book Recommended GREEN Ghat",
    parkingTitle: "Live Parking & E-Bus Shuttles",
    roadClosuresTitle: "Traffic Police Road Advisories",
    routePlannerTitle: "Personalized Safe Route Finder",
    myPassesTitle: "My Offline VIP Passes & Family Safety",
  },
  te: {
    brandTitle: "పుష్కర దర్శనం",
    brandSubtitle: "ICCC రాజమండ్రి సెంట్రల్ కమాండ్",
    navHome: "హోమ్",
    navBook: "VIP స్లాట్ బుక్",
    navLive: "373 ఘాట్లు లైవ్",
    navTraffic: "ట్రాఫిక్ & పార్కింగ్",
    navRoute: "నా మార్గం",
    navMyBookings: "నా పాస్‌లు & SOS",
    navAdmin: "ICCC అడ్మిన్",
    bigButtonMode: "పెద్ద బటన్",
    lowDataMode: "2G లో-డేటా",
    voiceAsk: "వాయిస్ సహాయం",
    heroLabel: "గోదావరి పుష్కరాలు • 9,918 మీ. నది తీరం",
    pilgrimsAtGhats: "ప్రస్తుతం ఘాట్లలో భక్తులు",
    updatedFromICCC: "సెంట్రల్ కమాండ్ (ICCC) నుండి లైవ్",
    secAgo: "సెకన్ల క్రితం",
    bookVipSlot: "VIP స్నాన స్లాట్ బుక్ చేయండి",
    viewLiveGhats: "373 లైవ్ ఘాట్లు చూడండి",
    planWheelchairRoute: "వీల్‌చైర్ & సురక్షిత మార్గం",
    sosEmergency: "SOS అత్యవసర సహాయం",
    greenLabel: "ఆకుపచ్చ • సురక్షితం",
    yellowLabel: "పసుపు • మధ్యస్థ రద్దీ",
    orangeLabel: "నారింజ • ఎక్కువ రద్దీ",
    redLabel: "ఎరుపు • నిండిపోయింది",
    rebalanceAlertTitle: "ICCC క్రౌడ్ రీ-బ్యాలెన్సర్ సూచన",
    switchToSuggested: "సురక్షిత గ్రీన్ ఘాట్ బుక్ చేయండి",
    parkingTitle: "లైవ్ పార్కింగ్ & E-బస్సు షటిల్స్",
    roadClosuresTitle: "ట్రాఫిక్ పోలీస్ రహదారి సూచనలు",
    routePlannerTitle: "మీ వ్యక్తిగత సురక్షిత మార్గం",
    myPassesTitle: "నా ఆఫ్‌లైన్ VIP పాస్‌లు & భద్రత",
  },
  hi: {
    brandTitle: "पुष्कर दर्शन",
    brandSubtitle: "ICCC राजमहेंद्रवरम सेंट्रल कमांड",
    navHome: "मुख्य पृष्ठ",
    navBook: "VIP स्लॉट बुक",
    navLive: "373 घाट लाइव",
    navTraffic: "यातायात व पार्किंग",
    navRoute: "मेरा मार्ग",
    navMyBookings: "मेरे पास व SOS",
    navAdmin: "ICCC एडमिन",
    bigButtonMode: "बड़े बटन",
    lowDataMode: "लो-डेटा 2G",
    voiceAsk: "वॉयस मदद",
    heroLabel: "गोदावरी पुष्करालु • 9,918 मीटर नदी तट",
    pilgrimsAtGhats: "अभी घाटों पर श्रद्धालु",
    updatedFromICCC: "सेंट्रल कमांड (ICCC) से लाइव",
    secAgo: "सेकंड पहले",
    bookVipSlot: "VIP स्नान स्लॉट बुक करें",
    viewLiveGhats: "373 लाइव घाट देखें",
    planWheelchairRoute: "व्हीलचेयर व सुरक्षित मार्ग",
    sosEmergency: "1-टैप SOS चिकित्सा",
    greenLabel: "हरा • सुरक्षित व खुला",
    yellowLabel: "पीला • मध्यम भीड़",
    orangeLabel: "नारंगी • अधिक भीड़",
    redLabel: "लाल • पूर्ण / बचें",
    rebalanceAlertTitle: "ICCC स्मार्ट भीड़ संतुलन सलाह",
    switchToSuggested: "सुझाया गया ग्रीन घाट बुक करें",
    parkingTitle: "लाइव पार्किंग व ई-बस शटल",
    roadClosuresTitle: "ट्रैफिक पुलिस सड़क सूचना",
    routePlannerTitle: "व्यक्तिगत सुरक्षित मार्ग खोजक",
    myPassesTitle: "मेरे ऑफ़लाइन VIP पास व सुरक्षा",
  },
  ta: {
    brandTitle: "புஷ்கர தரிசனம்",
    brandSubtitle: "ICCC ராஜமகேந்திரவரம் மையக் கட்டளை",
    navHome: "முகப்பு",
    navBook: "VIP முன்பதிவு",
    navLive: "373 காட்கள் நேரலை",
    navTraffic: "போக்குவரத்து",
    navRoute: "என் பாதை",
    navMyBookings: "பாஸ்கள் & SOS",
    navAdmin: "ICCC நிர்வாகம்",
    bigButtonMode: "பெரிய பொத்தான்",
    lowDataMode: "2G குறைந்த தரவு",
    voiceAsk: "குரல் உதவி",
    heroLabel: "கோதாவரி புஷ்கரலு • 9,918 மீ ஆற்றங்கரை",
    pilgrimsAtGhats: "தற்போது காட்களில் பக்தர்கள்",
    updatedFromICCC: "மையக் கட்டளையிலிருந்து (ICCC) நேரலை",
    secAgo: "வினாடிகளுக்கு முன்",
    bookVipSlot: "VIP குளியல் நேரம் முன்பதிவு",
    viewLiveGhats: "373 நேரலை காட்களைக் காண்க",
    planWheelchairRoute: "சக்கர நாற்காலி பாதுகாப்பான பாதை",
    sosEmergency: "1-தட்டு SOS மருத்துவ உதவி",
    greenLabel: "பச்சை • பாதுகாப்பானது",
    yellowLabel: "மஞ்சள் • மிதமான கூட்டம்",
    orangeLabel: "ஆரஞ்சு • அதிக கூட்டம்",
    redLabel: "சிவப்பு • நிரம்பியது",
    rebalanceAlertTitle: "ICCC கூட்ட சமநிலை பரிந்துரை",
    switchToSuggested: "பரிந்துரைக்கப்பட்ட பச்சை காட் முன்பதிவு",
    parkingTitle: "நேரலை வாகன நிறுத்தம் & மின்-பேருந்து",
    roadClosuresTitle: "போக்குவரத்து காவல்துறை அறிவிப்புகள்",
    routePlannerTitle: "தனிப்பட்ட பாதுகாப்பான பாதை",
    myPassesTitle: "எனது ஆஃப்லைன் VIP பாஸ்கள்",
  },
};
