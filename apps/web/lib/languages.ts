// Central, data-driven configuration for every Star Hindis language channel.
// Add a new language here; the application (middleware, routes, SEO, forms)
// picks it up without code changes elsewhere.

export type SocialLinks = {
  youtube?: string;
  facebook?: string;
  instagram?: string;
  threads?: string;
  whatsapp?: string;
};

export type LangContent = {
  ctaWatchIntro?: string;
  ctaJoin?: string;
  tagline: string;
  heroTitle: string;
  heroSubtitle: string;
  heroBody: string;
  nav: { home: string; videos: string; creators: string; businesses: string; services: string; join: string };
  introTitle: string;
  introComingSoon: string;
  socialTitle: string;
  socialComingSoon: string;
  latestTitle: string;
  latestSubtitle: string;
  latestEmpty?: string;
  creatorsTitle: string;
  creatorsBody: string;
  creatorRoles: string[];
  creatorsCta: string;
  businessTitle: string;
  businessBody: string;
  businessCta: string;
  professionalTitle: string;
  professionalBody: string;
  joinTitle: string;
  joinOptions: { value: string; label: string }[];
  networkTitle: string;
  networkLink: string;
  selectorLabel: string;
  comingSoon: string;
  aboutChannel: string;
};

export type SocialHandles = {
  youtube?: string;
  facebook?: string;
  instagram?: string;
  threads?: string;
  whatsapp?: string;
};

export type LanguageConfig = {
  code: string;
  name: string; // English language name
  nativeName: string;
  subdomain: string; // e.g. te.starhindis.com
  nativeBrand: string; // Star Hindis in native script
  rtl?: boolean;
  youtubeUrl?: string;
  youtubeChannelId?: string;
  facebookUrl?: string;
  instagramUrl?: string;
  threadsUrl?: string;
  whatsappUrl?: string;
  socialHandles?: SocialHandles;
  socialEnabled?: Partial<Record<'youtube' | 'facebook' | 'instagram' | 'threads' | 'whatsapp', boolean>>;
  introductionVideoUrl?: string;
  description: string;
  logo?: string;
  enabled: boolean;
  sortOrder: number;
  content: LangContent;
  seo: { title: string; description: string; keywords: string[] };
};

const JO = (labels: string[]) =>
  ['creator', 'business', 'professional', 'student', 'partner'].map((v, i) => ({
    value: v,
    label: labels[i],
  }));

// ---------- Hindi ----------
const hi: LanguageConfig = {
  code: 'hi',
  name: 'Hindi',
  nativeName: 'हिन्दी',
  subdomain: 'hi.starhindis.com',
  nativeBrand: 'स्टार हिंदिस',
  youtubeUrl: undefined,
  youtubeChannelId: undefined,
  facebookUrl: undefined,
  instagramUrl: undefined,
  threadsUrl: undefined,
  whatsappUrl: undefined,
  introductionVideoUrl: undefined,
  description: 'हिंदी भाषा का आधिकारिक Star Hindis चैनल।',
  enabled: true,
  sortOrder: 1,
  content: {
    tagline: 'डिजिटल स्टार्स ऑफ इंडिया',
    heroTitle: 'स्टार हिंदिस — हिंदी',
    heroSubtitle: 'हर भारतीय एक डिजिटल स्टार बने।',
    heroBody: 'यह Star Hindis का आधिकारिक हिंदी चैनल है। यहाँ क्रिएटर्स, बिज़नेस और लर्नर्स अपनी भाषा में जुड़ते हैं।',
    ctaWatchIntro: 'परिचय देखें',
    ctaJoin: 'Star Hindis से जुड़ें',
    nav: { home: 'होम', videos: 'वीडियो', creators: 'क्रिएटर्स', businesses: 'बिज़नेस', services: 'सेवाएँ', join: 'जुड़ें' },
    introTitle: 'चैनल परिचय',
    introComingSoon: 'चैनल परिचय वीडियो जल्द आएगा।',
    socialTitle: 'सोशल मीडिया',
    socialComingSoon: 'जल्द आएगा',
    latestTitle: 'नवीनतम सामग्री',
    latestSubtitle: 'हमारे नवीनतम वीडियो और अपडेट।',
    latestEmpty: 'YouTube सामग्री जल्द जुड़ेगी।',
    creatorsTitle: 'क्रिएटर्स के लिए अवसर',
    creatorsBody: 'वीडियो, वॉइस, अनुवाद, स्क्रिप्ट, एडिटिंग और डिज़ाइन में योगदान दें।',
    creatorRoles: ['वीडियो क्रिएटर', 'वॉइस आर्टिस्ट', 'अनुवादक', 'स्क्रिप्ट राइटर', 'वीडियो एडिटर', 'ग्राफिक डिज़ाइनर', 'थंबनेल डिज़ाइनर', 'सोशल मीडिया क्रिएटर'],
    creatorsCta: 'क्रिएटर बनें',
    businessTitle: 'बिज़नेस जुड़ें',
    businessBody: 'अपना बिज़नेस पंजीकृत करें और प्रमोशन पाएँ।',
    businessCta: 'बिज़नेस रजिस्टर करें',
    professionalTitle: 'प्रोफेशनल / पार्टनर',
    professionalBody: 'प्रोफेशनल्स, छात्र और पार्टनर्स का स्वागत है।',
    joinTitle: 'Star Hindis से जुड़ें',
    joinOptions: JO(['क्रिएटर', 'बिज़नेस', 'प्रोफेशनल', 'छात्र', 'पार्टनर']),
    networkTitle: 'Star Hindis नेटवर्क',
    networkLink: 'मुख्य Star Hindis पर जाएँ',
    selectorLabel: 'भाषा चुनें',
    comingSoon: 'Coming Soon',
    aboutChannel: 'इस चैनल के बारे में',
  },
  seo: {
    title: 'स्टार हिंदिस — हिंदी चैनल',
    description: 'Star Hindis का आधिकारिक हिंदी चैनल — क्रिएटर्स, बिज़नेस और लर्निंग का इकोसिस्टम।',
    keywords: ['Star Hindis', 'Hindi channel', 'Digital Stars of India'],
  },
};

// ---------- Urdu ----------
const ur: LanguageConfig = {
  code: 'ur',
  name: 'Urdu',
  nativeName: 'اردو',
  subdomain: 'ur.starhindis.com',
  nativeBrand: 'اسٹار ہندیس',
  rtl: true,
  youtubeUrl: undefined, youtubeChannelId: undefined, facebookUrl: undefined, instagramUrl: undefined, threadsUrl: undefined, whatsappUrl: undefined, introductionVideoUrl: undefined,
  description: 'اردو زبان کا آفیشل Star Hindis چینل۔',
  enabled: true, sortOrder: 2,
  content: {
    tagline: 'ڈیجیٹل اسٹارز آف انڈیا',
    heroTitle: 'اسٹار ہندیس — اردو',
    heroSubtitle: 'ہر بھارتی ایک ڈیجیٹل اسٹار بنے۔',
    heroBody: 'یہ Star Hindis کا آفیشل اردو چینل ہے۔ یہاں کریئیٹرز، بزنس اور لرنرز اپنی زبان میں جڑتے ہیں۔',
    ctaWatchIntro: 'تعارف دیکھیں',
    ctaJoin: 'Star Hindis میں شامل ہوں',
    nav: { home: 'ہوم', videos: 'ویڈیوز', creators: 'کریئیٹرز', businesses: 'بزنس', services: 'سروسز', join: 'شامل ہوں' },
    introTitle: 'چینل تعارف',
    introComingSoon: 'چینل تعارف ویڈیو جلد آئے گی۔',
    socialTitle: 'سوشل میڈیا',
    socialComingSoon: 'جلد آئے گا',
    latestTitle: 'تازہ ترین مواد',
    latestSubtitle: 'ہماری تازہ ترین ویڈیوز اور اپڈیٹس۔',
    latestEmpty: 'YouTube مواد جلد منسلک ہوگا۔',
    creatorsTitle: 'کریئیٹرز کے مواقع',
    creatorsBody: 'ویڈیو، وائس، ترجمہ، اسکرپٹ، ایڈیٹنگ اور ڈیزائن میں حصہ لیں۔',
    creatorRoles: ['ویڈیو کریئیٹر', 'وائس آرٹسٹ', 'مترجم', 'اسکرپٹ رائٹر', 'ویڈیو ایڈیٹر', 'گرافک ڈیزائنر', 'تھمب نیل ڈیزائنر', 'سوشل میڈیا کریئیٹر'],
    creatorsCta: 'کریئیٹر بنیں',
    businessTitle: 'بزنس شامل ہوں',
    businessBody: 'اپنا بزنس رجسٹر کریں اور پروموشن حاصل کریں۔',
    businessCta: 'بزنس رجسٹر کریں',
    professionalTitle: 'پروفیشنل / پارٹنر',
    professionalBody: 'پروفیشنلز، طلباء اور پارٹنرز کا خیرمقدم ہے۔',
    joinTitle: 'Star Hindis میں شامل ہوں',
    joinOptions: JO(['کریئیٹر', 'بزنس', 'پروفیشنل', 'طالب علم', 'پارٹنر']),
    networkTitle: 'Star Hindis نیٹ ورک',
    networkLink: 'مین Star Hindis پر جائیں',
    selectorLabel: 'زبان منتخب کریں',
    comingSoon: 'Coming Soon',
    aboutChannel: 'اس چینل کے بارے میں',
  },
  seo: { title: 'اسٹار ہندیس — اردو چینل', description: 'Star Hindis کا آفیشل اردو چینل — کریئیٹرز، بزنس اور لرننگ۔', keywords: ['Star Hindis', 'Urdu channel'] },
};

// ---------- Telugu ----------
const te: LanguageConfig = {
  code: 'te', name: 'Telugu', nativeName: 'తెలుగు', subdomain: 'te.starhindis.com', nativeBrand: 'స్టార్ హిందీస్',
  rtl: false,
  youtubeUrl: undefined, youtubeChannelId: undefined, facebookUrl: undefined, instagramUrl: undefined, threadsUrl: undefined, whatsappUrl: undefined, introductionVideoUrl: undefined,
  description: 'తెలుగు భాష అధికారిక Star Hindis ఛానెల్.',
  enabled: true, sortOrder: 3,
  content: {
    tagline: 'డిజిటల్ స్టార్స్ ఆఫ్ ఇండియా',
    heroTitle: 'స్టార్ హిందీస్ — తెలుగు',
    heroSubtitle: 'ప్రతి భారతీయుడు డిజిటల్ స్టార్ అవుతాడు.',
    heroBody: 'ఇది Star Hindis అధికారిక తెలుగు ఛానెల్. ఇక్కడ క్రియేటర్లు, వ్యాపారాలు మరియు లెర్నర్లు తమ భాషలో చేరతారు.',
    ctaWatchIntro: 'పరిచయం చూడండి',
    ctaJoin: 'Star Hindis లో చేరండి',
    nav: { home: 'హోమ్', videos: 'వీడియోలు', creators: 'క్రియేటర్లు', businesses: 'వ్యాపారాలు', services: 'సేవలు', join: 'చేరండి' },
    introTitle: 'ఛానెల్ పరిచయం',
    introComingSoon: 'ఛానెల్ పరిచయ వీడియో త్వరలో వస్తుంది.',
    socialTitle: 'సోషల్ మీడియా',
    socialComingSoon: 'త్వరలో',
    latestTitle: 'తాజా కంటెంట్',
    latestSubtitle: 'మా తాజా వీడియోలు మరియు అప్డేట్లు.',
    latestEmpty: 'YouTube కంటెంట్ త్వరలో కనెక్ట్ అవుతుంది.',
    creatorsTitle: 'క్రియేటర్లకు అవకాశాలు',
    creatorsBody: 'వీడియో, వాయిస్, అనువాదం, స్క్రిప్ట్, ఎడిటింగ్ మరియు డిజైన్‌లో పాల్గొనండి.',
    creatorRoles: ['వీడియో క్రియేటర్', 'వాయిస్ ఆర్టిస్ట్', 'అనువాదకుడు', 'స్క్రిప్ట్ రైటర్', 'వీడియో ఎడిటర్', 'గ్రాఫిక్ డిజైనర్', 'థంబ్‌నెయిల్ డిజైనర్', 'సోషల్ మీడియా క్రియేటర్'],
    creatorsCta: 'క్రియేటర్ అవ్వండి',
    businessTitle: 'వ్యాపారం చేరండి',
    businessBody: 'మీ వ్యాపారాన్ని నమోదు చేసి ప్రమోషన్ పొందండి.',
    businessCta: 'వ్యాపారం నమోదు',
    professionalTitle: 'ప్రొఫెషనల్ / పార్టనర్',
    professionalBody: 'ప్రొఫెషనల్స్, విద్యార్థులు మరియు పార్టనర్లు స్వాగతం.',
    joinTitle: 'Star Hindis లో చేరండి',
    joinOptions: JO(['క్రియేటర్', 'వ్యాపారం', 'ప్రొఫెషనల్', 'విద్యార్థి', 'పార్టనర్']),
    networkTitle: 'Star Hindis నెట్‌వర్క్',
    networkLink: 'ప్రధాన Star Hindis కు వెళ్లండి',
    selectorLabel: 'భాష ఎంచుకోండి',
    comingSoon: 'Coming Soon',
    aboutChannel: 'ఈ ఛానెల్ గురించి',
  },
  seo: { title: 'స్టార్ హిందీస్ — తెలుగు ఛానెల్', description: 'Star Hindis అధికారిక తెలుగు ఛానెల్ — క్రియేటర్లు, వ్యాపారాలు, లెర్నింగ్.', keywords: ['Star Hindis', 'Telugu channel'] },
};

// Helper to build remaining languages compactly.
function L(p: Partial<LanguageConfig> & Pick<LanguageConfig, 'code'|'name'|'nativeName'|'subdomain'|'nativeBrand'|'sortOrder'>): LanguageConfig {
  const content: LangContent = p.content ?? {
    tagline: 'Digital Stars of India',
    heroTitle: p.nativeBrand + ' — ' + p.name,
    heroSubtitle: 'Where every Indian becomes a digital star.',
    heroBody: 'This is the official ' + p.name + ' channel of Star Hindis.',
    nav: { home: 'Home', videos: 'Videos', creators: 'Creators', businesses: 'Businesses', services: 'Services', join: 'Join' },
    introTitle: 'About this channel',
    introComingSoon: 'Introduction video coming soon.',
    socialTitle: 'Social media',
    socialComingSoon: 'Coming soon',
    latestTitle: 'Latest content',
    latestSubtitle: 'Our latest videos and updates.',
    creatorsTitle: 'Opportunities for creators',
    creatorsBody: 'Contribute in video, voice, translation, script, editing and design.',
    creatorRoles: ['Video creator', 'Voice artist', 'Translator', 'Script writer', 'Video editor', 'Graphic designer', 'Thumbnail designer', 'Social media creator'],
    creatorsCta: 'Join as a creator',
    businessTitle: 'Join as a business',
    businessBody: 'Register your business and get promotion.',
    businessCta: 'Register business',
    professionalTitle: 'Professional / Partner',
    professionalBody: 'Professionals, students and partners are welcome.',
    joinTitle: 'Join Star Hindis',
    joinOptions: JO(['Creator', 'Business', 'Professional', 'Student', 'Partner']),
    networkTitle: 'Star Hindis Network',
    networkLink: 'Go to main Star Hindis',
    selectorLabel: 'Select language',
    comingSoon: 'Coming Soon',
    aboutChannel: 'About this channel',
  };
  return {
    youtubeUrl: undefined, youtubeChannelId: undefined, facebookUrl: undefined, instagramUrl: undefined, threadsUrl: undefined, whatsappUrl: undefined, introductionVideoUrl: undefined,
    description: p.description ?? ('Official ' + p.name + ' channel of Star Hindis.'),
    enabled: true, rtl: false, ...p,
    content,
    seo: p.seo ?? { title: p.nativeBrand + ' — ' + p.name + ' channel', description: 'Official ' + p.name + ' channel of Star Hindis.', keywords: ['Star Hindis', p.name + ' channel'] },
  } as LanguageConfig;
}

const ta = L({ code:'ta', name:'Tamil', nativeName:'தமிழ்', subdomain:'ta.starhindis.com', nativeBrand:'ஸ்டார் ஹிந்தீஸ்', sortOrder:4, rtl:false,
  content: {
    tagline: 'டிஜிட்டல் ஸ்டார்ஸ் ஆஃப் இந்தியா',
    heroTitle: 'ஸ்டார் ஹிந்தீஸ் — தமிழ்',
    heroSubtitle: 'ஒவ்வொரு இந்தியரும் டிஜிட்டல் ஸ்டார் ஆகிறார்.',
    heroBody: 'இது Star Hindis-இன் அதிகாரப்பூர்வ தமிழ் சேனல். இங்கே கிரியேட்டர்கள், வணிகங்கள் மற்றும் கற்றவர்கள் தங்கள் மொழியில் இணைகிறார்கள்.',
    nav: { home:'முகப்பு', videos:'வீடியோக்கள்', creators:'கிரியேட்டர்கள்', businesses:'வணிகங்கள்', services:'சேவைகள்', join:'சேரவும்' },
    introTitle:'சேனல் அறிமுகம்', introComingSoon:'சேனல் அறிமுக வீடியோ விரைவில் வரும்.',
    socialTitle:'சமூக ஊடகம்', socialComingSoon:'விரைவில்',
    latestTitle:'சமீபத்திய உள்ளடக்கம்', latestSubtitle:'எங்கள் சமீபத்திய வீடியோக்கள் மற்றும் புதுப்பிப்புகள்.',
    creatorsTitle:'கிரியேட்டர்களுக்கான வாய்ப்புகள்', creatorsBody:'வீடியோ, குரல், மொழிபெயர்ப்பு, ஸ்கிரிப்ட், எடிட்டிங் மற்றும் டிசைனில் பங்களியுங்கள்.',
    creatorRoles:['வீடியோ கிரியேட்டர்','வாய்ஸ் ஆர்டிஸ்ட்','மொழிபெயர்ப்பாளர்','ஸ்கிரிப்ட் ரைட்டர்','வீடியோ எடிட்டர்','கிராஃபிக் டிசைனர்','தம்ப்நெயில் டிசைனர்','சமூக ஊடக கிரியேட்டர்'],
    creatorsCta:'கிரியேட்டர் ஆகுங்கள்',
    businessTitle:'வணிகம் சேரவும்', businessBody:'உங்கள் வணிகத்தை பதிவு செய்து விளம்பரம் பெறுங்கள்.',
    businessCta:'வணிகம் பதிவு',
    professionalTitle:'புரோபெஷனல் / பார்ட்னர்', professionalBody:'புரோபெஷனல்கள், மாணவர்கள் மற்றும் பார்ட்னர்கள் வரவேற்கப்படுகிறார்கள்.',
    joinTitle:'Star Hindis-இல் சேரவும்', joinOptions: JO(['கிரியேட்டர்','வணிகம்','புரோபெஷனல்','மாணவர்','பார்ட்னர்']),
    networkTitle:'Star Hindis நெட்வொர்க்', networkLink:'முதன்மை Star Hindis-க்கு செல்லவும்',
    selectorLabel:'மொழி தேர்வு', comingSoon: 'Coming Soon', aboutChannel:'இந்த சேனல் பற்றி',
  },
  seo: { title: 'ஸ்டார் ஹிந்தீஸ் — தமிழ் சேனல்', description: 'Star Hindis அதிகாரப்பூர்வ தமிழ் சேனல்.', keywords: ['Star Hindis','Tamil channel'] },
});

const kn = L({ code:'kn', name:'Kannada', nativeName:'ಕನ್ನಡ', subdomain:'kn.starhindis.com', nativeBrand:'ಸ್ಟಾರ್ ಹಿಂದಿಸ್', sortOrder:5,
  content: {
    tagline: 'ಡಿಜಿಟಲ್ ಸ್ಟಾರ್ಸ್ ಆಫ್ ಇಂಡಿಯಾ',
    heroTitle: 'ಸ್ಟಾರ್ ಹಿಂದಿಸ್ — ಕನ್ನಡ',
    heroSubtitle: 'ಪ್ರತಿ ಭಾರತೀಯನೂ ಡಿಜಿಟಲ್ ಸ್ಟಾರ್ ಆಗುತ್ತಾನೆ.',
    heroBody: 'ಇದು Star Hindis ಅಧಿಕೃತ ಕನ್ನಡ ಚಾನೆಲ್. ಇಲ್ಲಿ ಕ್ರಿಯೇಟರ್‌ಗಳು, ವ್ಯಾಪಾರಗಳು ಮತ್ತು ಕಲಿಯುವವರು ತಮ್ಮ ಭಾಷೆಯಲ್ಲಿ ಸೇರುತ್ತಾರೆ.',
    nav: { home:'ಹೋಮ್', videos:'ವೀಡಿಯೊಗಳು', creators:'ಕ್ರಿಯೇಟರ್‌ಗಳು', businesses:'ವ್ಯಾಪಾರಗಳು', services:'ಸೇವೆಗಳು', join:'ಸೇರಿ' },
    introTitle:'ಚಾನೆಲ್ ಪರಿಚಯ', introComingSoon:'ಚಾನೆಲ್ ಪರಿಚಯ ವೀಡಿಯೋ ಶೀಘ್ರದಲ್ಲಿ.',
    socialTitle:'ಸಾಮಾಜಿಕ ಮಾಧ್ಯಮ', socialComingSoon:'ಶೀಘ್ರದಲ್ಲಿ',
    latestTitle:'ಇತ್ತೀಚಿನ ವಿಷಯ', latestSubtitle:'ನಮ್ಮ ಇತ್ತೀಚಿನ ವೀಡಿಯೊಗಳು ಮತ್ತು ನವೀಕರಣಗಳು.',
    creatorsTitle:'ಕ್ರಿಯೇಟರ್‌ಗಳಿಗೆ ಅವಕಾಶಗಳು', creatorsBody:'ವೀಡಿಯೋ, ಧ್ವನಿ, ಅನುವಾದ, ಸ್ಕ್ರಿಪ್ಟ್, ಎಡಿಟಿಂಗ್ ಮತ್ತು ವಿನ್ಯಾಸದಲ್ಲಿ ಕೊಡುಗೆ ನೀಡಿ.',
    creatorRoles:['ವೀಡಿಯೋ ಕ್ರಿಯೇಟರ್','ವಾಯ್ಸ್ ಆರ್ಟಿಸ್ಟ್','ಅನುವಾದಕ','ಸ್ಕ್ರಿಪ್ಟ್ ರೈಟರ್','ವೀಡಿಯೋ ಎಡಿಟರ್','ಗ್ರಾಫಿಕ್ ಡಿಸೈನರ್','ಥಂಬ್‌ನೇಲ್ ಡಿಸೈನರ್','ಸೋಶಿಯಲ್ ಮೀಡಿಯಾ ಕ್ರಿಯೇಟರ್'],
    creatorsCta:'ಕ್ರಿಯೇಟರ್ ಆಗಿ', businessTitle:'ವ್ಯಾಪಾರ ಸೇರಿ', businessBody:'ನಿಮ್ಮ ವ್ಯಾಪಾರವನ್ನು ನೋಂದಾಯಿಸಿ ಮತ್ತು ಪ್ರಚಾರ ಪಡೆಯಿರಿ.',
    businessCta:'ವ್ಯಾಪಾರ ನೋಂದಣಿ', professionalTitle:'ಪ್ರೊಫೆಷನಲ್ / ಪಾರ್ಟ್ನರ್', professionalBody:'ಪ್ರೊಫೆಷನಲ್‌ಗಳು, ವಿದ್ಯಾರ್ಥಿಗಳು ಮತ್ತು ಪಾರ್ಟ್ನರ್‌ಗಳಿಗೆ ಸ್ವಾಗತ.',
    joinTitle:'Star Hindis ಗೆ ಸೇರಿ', joinOptions: JO(['ಕ್ರಿಯೇಟರ್','ವ್ಯಾಪಾರ','ಪ್ರೊಫೆಷನಲ್','ವಿದ್ಯಾರ್ಥಿ','ಪಾರ್ಟ್ನರ್']),
    networkTitle:'Star Hindis ನೆಟ್ವರ್ಕ್', networkLink:'ಮುಖ್ಯ Star Hindis ಗೆ ಹೋಗಿ',
    selectorLabel:'ಭಾಷೆ ಆಯ್ಕೆ', comingSoon: 'Coming Soon', aboutChannel:'ಈ ಚಾನೆಲ್ ಬಗ್ಗೆ',
  },
  seo: { title: 'ಸ್ಟಾರ್ ಹಿಂದಿಸ್ — ಕನ್ನಡ ಚಾನೆಲ್', description: 'Star Hindis ಅಧಿಕೃತ ಕನ್ನಡ ಚಾನೆಲ್.', keywords: ['Star Hindis','Kannada channel'] },
});

const ml = L({ code:'ml', name:'Malayalam', nativeName:'മലയാളം', subdomain:'ml.starhindis.com', nativeBrand:'സ്റ്റാർ ഹിന്ദീസ്', sortOrder:6,
  content: {
    tagline: 'ഡിജിറ്റൽ സ്റ്റാർസ് ഓഫ് ഇന്ത്യ',
    heroTitle: 'സ്റ്റാർ ഹിന്ദീസ് — മലയാളം',
    heroSubtitle: 'ഓരോ ഇന്ത്യക്കാരനും ഡിജിറ്റൽ സ്റ്റാർ ആകുന്നു.',
    heroBody: 'ഇത് Star Hindis-ന്റെ ഔദ്യോഗിക മലയാളം ചാനലാണ്. ഇവിടെ ക്രിയേറ്റർമാർ, ബിസിനസ്സുകൾ, പഠിതാക്കൾ സ്വന്തം ഭാഷയിൽ ചേരുന്നു.',
    nav: { home:'ഹോം', videos:'വീഡിയോകൾ', creators:'ക്രിയേറ്റർമാർ', businesses:'ബിസിനസ്സുകൾ', services:'സേവനങ്ങൾ', join:'ചേരുക' },
    introTitle:'ചാനൽ പരിചയം', introComingSoon:'ചാനൽ പരിചയ വീഡിയോ ഉടൻ.',
    socialTitle:'സോഷ്യൽ മീഡിയ', socialComingSoon:'ഉടൻ',
    latestTitle:'ഏറ്റവും പുതിയ ഉള്ളടക്കം', latestSubtitle:'ഞങ്ങളുടെ ഏറ്റവും പുതിയ വീഡിയോകളും അപ്ഡേറ്റുകളും.',
    creatorsTitle:'ക്രിയേറ്റർമാർക്കുള്ള അവസരങ്ങൾ', creatorsBody:'വീഡിയോ, വോയ്സ്, വിവർത്തനം, സ്ക്രിപ്റ്റ്, എഡിറ്റിംഗ്, ഡിസൈൻ എന്നിവയിൽ സംഭാവന നൽകുക.',
    creatorRoles:['വീഡിയോ ക്രിയേറ്റർ','വോയ്സ് ആർട്ടിസ്റ്റ്','വിവർത്തകൻ','സ്ക്രിപ്റ്റ് റൈറ്റർ','വീഡിയോ എഡിറ്റർ','ഗ്രാഫിക് ഡിസൈനർ','തംബ്നെയിൽ ഡിസൈനർ','സോഷ്യൽ മീഡിയ ക്രിയേറ്റർ'],
    creatorsCta:'ക്രിയേറ്റർ ആകുക', businessTitle:'ബിസിനസ്സ് ചേരുക', businessBody:'നിങ്ങളുടെ ബിസിനസ്സ് രജിസ്റ്റർ ചെയ്ത് പ്രൊമോഷൻ നേടുക.',
    businessCta:'ബിസിനസ്സ് രജിസ്റ്റർ', professionalTitle:'പ്രൊഫഷണൽ / പാർട്ട്ണർ', professionalBody:'പ്രൊഫഷണലുകൾ, വിദ്യാർത്ഥികൾ, പാർട്ട്ണർമാർ സ്വാഗതം.',
    joinTitle:'Star Hindis-ൽ ചേരുക', joinOptions: JO(['ക്രിയേറ്റർ','ബിസിനസ്സ്','പ്രൊഫഷണൽ','വിദ്യാർത്ഥി','പാർട്ട്ണർ']),
    networkTitle:'Star Hindis നെറ്റ്വർക്ക്', networkLink:'പ്രധാന Star Hindis-ലേക്ക് പോകുക',
    selectorLabel:'ഭാഷ തിരഞ്ഞെടുക്കുക', comingSoon: 'Coming Soon', aboutChannel:'ഈ ചാനലിനെക്കുറിച്ച്',
  },
  seo: { title: 'സ്റ്റാർ ഹിന്ദീസ് — മലയാളം ചാനൽ', description: 'Star Hindis ഔദ്യോഗിക മലയാളം ചാനൽ.', keywords: ['Star Hindis','Malayalam channel'] },
});

const bn = L({ code:'bn', name:'Bengali', nativeName:'বাংলা', subdomain:'bn.starhindis.com', nativeBrand:'স্টার হিন্দিস', sortOrder:7,
  content: {
    tagline: 'ডিজিটাল স্টার্স অফ ইন্ডিয়া',
    heroTitle: 'স্টার হিন্দিস — বাংলা',
    heroSubtitle: 'প্রতিটি ভারতীয় একজন ডিজিটাল স্টার হয়ে ওঠে।',
    heroBody: 'এটি Star Hindis-এর অফিসিয়াল বাংলা চ্যানেল। এখানে ক্রিয়েটর, ব্যবসা এবং লার্নাররা নিজেদের ভাষায় যুক্ত হন।',
    nav: { home:'হোম', videos:'ভিডিও', creators:'ক্রিয়েটর', businesses:'ব্যবসা', services:'সেবা', join:'যোগ দিন' },
    introTitle:'চ্যানেল পরিচিতি', introComingSoon:'চ্যানেল পরিচিতি ভিডিও শীঘ্রই।',
    socialTitle:'সোশ্যাল মিডিয়া', socialComingSoon:'শীঘ্রই',
    latestTitle:'সর্বশেষ কন্টেন্ট', latestSubtitle:'আমাদের সর্বশেষ ভিডিও ও আপডেট।',
    creatorsTitle:'ক্রিয়েটরদের সুযোগ', creatorsBody:'ভিডিও, ভয়েস, অনুবাদ, স্ক্রিপ্ট, এডিটিং ও ডিজাইনে অবদান রাখুন।',
    creatorRoles:['ভিডিও ক্রিয়েটর','ভয়েস আর্টিস্ট','অনুবাদক','স্ক্রিপ্ট রাইটার','ভিডিও এডিটর','গ্রাফিক ডিজাইনার','থাম্বনেইল ডিজাইনার','সোশ্যাল মিডিয়া ক্রিয়েটর'],
    creatorsCta:'ক্রিয়েটর হোন', businessTitle:'ব্যবসা যোগ দিন', businessBody:'ব্যবসা নিবন্ধন করুন ও প্রচার পান।',
    businessCta:'ব্যবসা নিবন্ধন', professionalTitle:'প্রফেশনাল / পার্টনার', professionalBody:'প্রফেশনাল, ছাত্র ও পার্টনারদের স্বাগতম।',
    joinTitle:'Star Hindis-এ যোগ দিন', joinOptions: JO(['ক্রিয়েটর','ব্যবসা','প্রফেশনাল','ছাত্র','পার্টনার']),
    networkTitle:'Star Hindis নেটওয়ার্ক', networkLink:'মূল Star Hindis-এ যান',
    selectorLabel:'ভাষা নির্বাচন', comingSoon: 'Coming Soon', aboutChannel:'এই চ্যানেল সম্পর্কে',
  },
  seo: { title: 'স্টার হিন্দিস — বাংলা চ্যানেল', description: 'Star Hindis অফিসিয়াল বাংলা চ্যানেল।', keywords: ['Star Hindis','Bengali channel'] },
});

const mr = L({ code:'mr', name:'Marathi', nativeName:'मराठी', subdomain:'mr.starhindis.com', nativeBrand:'स्टार हिंदिस', sortOrder:8,
  content: {
    tagline: 'डिजिटल स्टार्स ऑफ इंडिया',
    heroTitle: 'स्टार हिंदिस — मराठी',
    heroSubtitle: 'प्रत्येक भारतीय एक डिजिटल स्टार बनतो.',
    heroBody: 'हे Star Hindis चे अधिकृत मराठी चॅनेल आहे. येथे क्रिएटर्स, व्यवसाय आणि लर्नर्स आपल्या भाषेत जोडले जातात.',
    nav: { home:'होम', videos:'व्हिडिओ', creators:'क्रिएटर्स', businesses:'व्यवसाय', services:'सेवा', join:'सामील व्हा' },
    introTitle:'चॅनेल परिचय', introComingSoon:'चॅनेल परिचय व्हिडिओ लवकरच.',
    socialTitle:'सोशल मीडिया', socialComingSoon:'लवकरच',
    latestTitle:'नवीनतम सामग्री', latestSubtitle:'आमचे नवीनतम व्हिडिओ आणि अपडेट्स.',
    creatorsTitle:'क्रिएटर्ससाठी संधी', creatorsBody:'व्हिडिओ, व्हॉइस, भाषांतर, स्क्रिप्ट, एडिटिंग आणि डिझाइनमध्ये योगदान द्या.',
    creatorRoles:['व्हिडिओ क्रिएटर','व्हॉइस आर्टिस्ट','भाषांतरकार','स्क्रिप्ट रायटर','व्हिडिओ एडिटर','ग्राफिक डिझायनर','थंबनेल डिझायनर','सोशल मीडिया क्रिएटर'],
    creatorsCta:'क्रिएटर व्हा', businessTitle:'व्यवसाय सामील व्हा', businessBody:'व्यवसाय नोंदणी करा आणि प्रमोशन मिळवा.',
    businessCta:'व्यवसाय नोंदणी', professionalTitle:'प्रोफेशनल / पार्टनर', professionalBody:'प्रोफेशनल्स, विद्यार्थी आणि पार्टनर्सचे स्वागत.',
    joinTitle:'Star Hindis मध्ये सामील व्हा', joinOptions: JO(['क्रिएटर','व्यवसाय','प्रोफेशनल','विद्यार्थी','पार्टनर']),
    networkTitle:'Star Hindis नेटवर्क', networkLink:'मुख्य Star Hindis वर जा',
    selectorLabel:'भाषा निवडा', comingSoon: 'Coming Soon', aboutChannel:'या चॅनेलबद्दल',
  },
  seo: { title: 'स्टार हिंदिस — मराठी चॅनेल', description: 'Star Hindis अधिकृत मराठी चॅनेल.', keywords: ['Star Hindis','Marathi channel'] },
});

const pa = L({ code:'pa', name:'Punjabi', nativeName:'ਪੰਜਾਬੀ', subdomain:'pa.starhindis.com', nativeBrand:'ਸਟਾਰ ਹਿੰਦਿਸ', sortOrder:9,
  content: {
    tagline: 'ਡਿਜੀਟਲ ਸਟਾਰਜ਼ ਆਫ਼ ਇੰਡੀਆ',
    heroTitle: 'ਸਟਾਰ ਹਿੰਦਿਸ — ਪੰਜਾਬੀ',
    heroSubtitle: 'ਹਰ ਭਾਰਤੀ ਇੱਕ ਡਿਜੀਟਲ ਸਟਾਰ ਬਣਦਾ ਹੈ।',
    heroBody: 'ਇਹ Star Hindis ਦਾ ਅਧਿਕਾਰਤ ਪੰਜਾਬੀ ਚੈਨਲ ਹੈ। ਇੱਥੇ ਕ੍ਰਿਏਟਰ, ਕਾਰੋਬਾਰ ਅਤੇ ਲਰਨਰ ਆਪਣੀ ਭਾਸ਼ਾ ਵਿੱਚ ਜੁੜਦੇ ਹਨ।',
    nav: { home:'ਹੋਮ', videos:'ਵੀਡੀਓ', creators:'ਕ੍ਰਿਏਟਰ', businesses:'ਕਾਰੋਬਾਰ', services:'ਸੇਵਾਵਾਂ', join:'ਜੁੜੋ' },
    introTitle:'ਚੈਨਲ ਜਾਣ-ਪਛਾਣ', introComingSoon:'ਚੈਨਲ ਜਾਣ-ਪਛਾਣ ਵੀਡੀਓ ਜਲਦੀ।',
    socialTitle:'ਸੋਸ਼ਲ ਮੀਡੀਆ', socialComingSoon:'ਜਲਦੀ',
    latestTitle:'ਤਾਜ਼ਾ ਸਮੱਗਰੀ', latestSubtitle:'ਸਾਡੇ ਤਾਜ਼ਾ ਵੀਡੀਓ ਅਤੇ ਅੱਪਡੇਟ।',
    creatorsTitle:'ਕ੍ਰਿਏਟਰਾਂ ਲਈ ਮੌਕੇ', creatorsBody:'ਵੀਡੀਓ, ਵੌਇਸ, ਅਨੁਵਾਦ, ਸਕ੍ਰਿਪਟ, ਐਡਿਟਿੰਗ ਅਤੇ ਡਿਜ਼ਾਈਨ ਵਿੱਚ ਯੋਗਦਾਨ ਦਿਓ।',
    creatorRoles:['ਵੀਡੀਓ ਕ੍ਰਿਏਟਰ','ਵੌਇਸ ਆਰਟਿਸਟ','ਅਨੁਵਾਦਕ','ਸਕ੍ਰਿਪਟ ਰਾਈਟਰ','ਵੀਡੀਓ ਐਡੀਟਰ','ਗ੍ਰਾਫਿਕ ਡਿਜ਼ਾਈਨਰ','ਥੰਬਨੇਲ ਡਿਜ਼ਾਈਨਰ','ਸੋਸ਼ਲ ਮੀਡੀਆ ਕ੍ਰਿਏਟਰ'],
    creatorsCta:'ਕ੍ਰਿਏਟਰ ਬਣੋ', businessTitle:'ਕਾਰੋਬਾਰ ਸ਼ਾਮਲ ਹੋਵੋ', businessBody:'ਆਪਣਾ ਕਾਰੋਬਾਰ ਰਜਿਸਟਰ ਕਰੋ ਅਤੇ ਪ੍ਰਮੋਸ਼ਨ ਪਾਓ।',
    businessCta:'ਕਾਰੋਬਾਰ ਰਜਿਸਟਰ', professionalTitle:'ਪ੍ਰੋਫੈਸ਼ਨਲ / ਪਾਰਟਨਰ', professionalBody:'ਪ੍ਰੋਫੈਸ਼ਨਲ, ਵਿਦਿਆਰਥੀ ਅਤੇ ਪਾਰਟਨਰ ਸੁਆਗਤ ਹਨ।',
    joinTitle:'Star Hindis ਵਿੱਚ ਸ਼ਾਮਲ ਹੋਵੋ', joinOptions: JO(['ਕ੍ਰਿਏਟਰ','ਕਾਰੋਬਾਰ','ਪ੍ਰੋਫੈਸ਼ਨਲ','ਵਿਦਿਆਰਥੀ','ਪਾਰਟਨਰ']),
    networkTitle:'Star Hindis ਨੈੱਟਵਰਕ', networkLink:'ਮੁੱਖ Star Hindis ਤੇ ਜਾਓ',
    selectorLabel:'ਭਾਸ਼ਾ ਚੁਣੋ', comingSoon: 'Coming Soon', aboutChannel:'ਇਸ ਚੈਨਲ ਬਾਰੇ',
  },
  seo: { title: 'ਸਟਾਰ ਹਿੰਦਿਸ — ਪੰਜਾਬੀ ਚੈਨਲ', description: 'Star Hindis ਅਧਿਕਾਰਤ ਪੰਜਾਬੀ ਚੈਨਲ।', keywords: ['Star Hindis','Punjabi channel'] },
});

const gu = L({ code:'gu', name:'Gujarati', nativeName:'ગુજરાતી', subdomain:'gu.starhindis.com', nativeBrand:'સ્ટાર હિંદિસ', sortOrder:10,
  content: {
    tagline: 'ડિજિટલ સ્ટાર્સ ઓફ ઇન્ડિયા',
    heroTitle: 'સ્ટાર હિંદિસ — ગુજરાતી',
    heroSubtitle: 'દરેક ભારતીય એક ડિજિટલ સ્ટાર બને છે.',
    heroBody: 'આ Star Hindis નું અધિકૃત ગુજરાતી ચેનલ છે. અહીં ક્રિએટર, વ્યાપાર અને લર્નર પોતાની ભાષામાં જોડાય છે.',
    nav: { home:'હોમ', videos:'વીડિઓ', creators:'ક્રિએટર', businesses:'વ્યાપાર', services:'સેવાઓ', join:'જોડાઓ' },
    introTitle:'ચેનલ પરિચય', introComingSoon:'ચેનલ પરિચય વીડિઓ ટૂંક સમયમાં.',
    socialTitle:'સોશિયલ મીડિયા', socialComingSoon:'ટૂંક સમયમાં',
    latestTitle:'નવીનતમ સામગ્રી', latestSubtitle:'અમારા નવીનતમ વીડિઓ અને અપડેટ્સ.',
    creatorsTitle:'ક્રિએટર માટે તકો', creatorsBody:'વીડિઓ, વૉઇસ, અનુવાદ, સ્ક્રિપ્ટ, એડિટિંગ અને ડિઝાઇનમાં યોગદાન આપો.',
    creatorRoles:['વીડિઓ ક્રિએટર','વૉઇસ આર્ટિસ્ટ','અનુવાદક','સ્ક્રિપ્ટ રાઇટર','વીડિઓ એડિટર','ગ્રાફિક ડિઝાઇનર','થંબનેલ ડિઝાઇનર','સોશિયલ મીડિયા ક્રિએટર'],
    creatorsCta:'ક્રિએટર બનો', businessTitle:'વ્યાપાર જોડાઓ', businessBody:'વ્યાપાર નોંધણી કરો અને પ્રમોશન મેળવો.',
    businessCta:'વ્યાપાર નોંધણી', professionalTitle:'પ્રોફેશનલ / પાર્ટનર', professionalBody:'પ્રોફેશનલ, વિદ્યાર્થી અને પાર્ટનર સ્વાગત છે.',
    joinTitle:'Star Hindis માં જોડાઓ', joinOptions: JO(['ક્રિએટર','વ્યાપાર','પ્રોફેશનલ','વિદ્યાર્થી','પાર્ટનર']),
    networkTitle:'Star Hindis નેટવર્ક', networkLink:'મુખ્ય Star Hindis પર જાઓ',
    selectorLabel:'ભાષા પસંદ કરો', comingSoon: 'Coming Soon', aboutChannel:'આ ચેનલ વિશે',
  },
  seo: { title: 'સ્ટાર હિંદિસ — ગુજરાતી ચેનલ', description: 'Star Hindis અધિકૃત ગુજરાતી ચેનલ.', keywords: ['Star Hindis','Gujarati channel'] },
});

const or_ = L({ code:'or', name:'Odia', nativeName:'ଓଡ଼ିଆ', subdomain:'or.starhindis.com', nativeBrand:'ଷ୍ଟାର ହିନ୍ଦିସ', sortOrder:11,
  content: {
    tagline: 'ଡିଜିଟାଲ ଷ୍ଟାର୍ସ ଅଫ୍ ଇଣ୍ଡିଆ',
    heroTitle: 'ଷ୍ଟାର ହିନ୍ଦିସ — ଓଡ଼ିଆ',
    heroSubtitle: 'ପ୍ରତ୍ୟେକ ଭାରତୀୟ ଏକ ଡିଜିଟାଲ ଷ୍ଟାର ହୁଅନ୍ତି।',
    heroBody: 'ଏହା Star Hindisର ଅଧିକୃତ ଓଡ଼ିଆ ଚ୍ୟାନେଲ। ଏଠାରେ କ୍ରିଏଟର, ବ୍ୟବସାୟ ଏବଂ ଲର୍ନର ନିଜ ଭାଷାରେ ଯୋଗ ଦିଅନ୍ତି।',
    nav: { home:'ହୋମ', videos:'ଭିଡିଓ', creators:'କ୍ରିଏଟର', businesses:'ବ୍ୟବସାୟ', services:'ସେବା', join:'ଯୋଗ ଦିଅନ୍ତୁ' },
    introTitle:'ଚ୍ୟାନେଲ ପରିଚୟ', introComingSoon:'ଚ୍ୟାନେଲ ପରିଚୟ ଭିଡିଓ ଶୀଘ୍ର।',
    socialTitle:'ସୋସିଆଲ ମିଡିଆ', socialComingSoon:'ଶୀଘ୍ର',
    latestTitle:'ନୂତନ ବିଷୟବସ୍ତୁ', latestSubtitle:'ଆମର ନୂତନ ଭିଡିଓ ଏବଂ ଅପଡେଟ୍।',
    creatorsTitle:'କ୍ରିଏଟର ପାଇଁ ସୁଯୋଗ', creatorsBody:'ଭିଡିଓ, ଭଏସ, ଅନୁବାଦ, ସ୍କ୍ରିପ୍ଟ, ଏଡିଟିଂ ଏବଂ ଡିଜାଇନରେ ଯୋଗଦାନ କରନ୍ତୁ।',
    creatorRoles:['ଭିଡିଓ କ୍ରିଏଟର','ଭଏସ ଆର୍ଟିଷ୍ଟ','ଅନୁବାଦକ','ସ୍କ୍ରିପ୍ଟ ରାଇଟର','ଭିଡିଓ ଏଡିଟର','ଗ୍ରାଫିକ ଡିଜାଇନର','ଥମ୍ବନେଲ ଡିଜାଇନର','ସୋସିଆଲ ମିଡିଆ କ୍ରିଏଟର'],
    creatorsCta:'କ୍ରିଏଟର ହୁଅନ୍ତୁ', businessTitle:'ବ୍ୟବସାୟ ଯୋଗ ଦିଅନ୍ତୁ', businessBody:'ବ୍ୟବସାୟ ପଞ୍ଜୀକରଣ କରନ୍ତୁ ଏବଂ ପ୍ରମୋସନ ପାଆନ୍ତୁ।',
    businessCta:'ବ୍ୟବସାୟ ପଞ୍ଜୀକରଣ', professionalTitle:'ପ୍ରଫେସନାଲ / ପାର୍ଟନର', professionalBody:'ପ୍ରଫେସନାଲ, ଛାତ୍ର ଏବଂ ପାର୍ଟନର ସ୍ୱାଗତ।',
    joinTitle:'Star Hindisରେ ଯୋଗ ଦିଅନ୍ତୁ', joinOptions: JO(['କ୍ରିଏଟର','ବ୍ୟବସାୟ','ପ୍ରଫେସନାଲ','ଛାତ୍ର','ପାର୍ଟନର']),
    networkTitle:'Star Hindis ନେଟୱର୍କ', networkLink:'ମୁଖ୍ୟ Star Hindisକୁ ଯାଆନ୍ତୁ',
    selectorLabel:'ଭାଷା ବାଛନ୍ତୁ', comingSoon: 'Coming Soon', aboutChannel:'ଏହି ଚ୍ୟାନେଲ ବିଷୟରେ',
  },
  seo: { title: 'ଷ୍ଟାର ହିନ୍ଦିସ — ଓଡ଼ିଆ ଚ୍ୟାନେଲ', description: 'Star Hindis ଅଧିକୃତ ଓଡ଼ିଆ ଚ୍ୟାନେଲ।', keywords: ['Star Hindis','Odia channel'] },
});

const as = L({ code:'as', name:'Assamese', nativeName:'অসমীয়া', subdomain:'as.starhindis.com', nativeBrand:'ষ্টাৰ হিন্দিছ', sortOrder:12,
  content: {
    tagline: 'ডিজিটেল ষ্টাৰ্ছ অফ ইণ্ডিয়া',
    heroTitle: 'ষ্টাৰ হিন্দিছ — অসমীয়া',
    heroSubtitle: 'প্ৰতিজন ভাৰতীয় এজন ডিজিটেল ষ্টাৰ হয়।',
    heroBody: 'এইটো Star Hindisৰ অফিচিয়েল অসমীয়া চেনেল। ইয়াত ক্ৰিয়েটৰ, ব্যৱসায় আৰু লাৰ্নাৰে নিজৰ ভাষাত যোগ দিয়ে।',
    nav: { home:'হোম', videos:'ভিডিঅ', creators:'ক্ৰিয়েটৰ', businesses:'ব্যৱসায়', services:'সেৱা', join:'যোগ দিয়ক' },
    introTitle:'চেনেল পৰিচয়', introComingSoon:'চেনেল পৰিচয় ভিডিঅ সোনকালে।',
    socialTitle:"ছ'চিয়েল মিডিয়া", socialComingSoon:'সোনকালে',
    latestTitle:'শেহতীয়া বিষয়বস্তু', latestSubtitle:'আমাৰ শেহতীয়া ভিডিঅ আৰু আপডেট।',
    creatorsTitle:'ক্ৰিয়েটৰৰ বাবে সুযোগ', creatorsBody:'ভিডিঅ, ভইচ, অনুবাদ, স্ক্ৰিপ্ট, এডিটিং আৰু ডিজাইনত বৰঙণি আগবঢ়াওক।',
    creatorRoles:['ভিডিঅ ক্ৰিয়েটৰ','ভইচ আৰ্টিষ্ট','অনুবাদক','স্ক্ৰিপ্ট ৰাইটাৰ','ভিডিঅ এডিটৰ','গ্ৰাফিক ডিজাইনাৰ','থাম্বনেইল ডিজাইনাৰ',"ছ'চিয়েল মিডিয়া ক্ৰিয়েটৰ"],
    creatorsCta:'ক্ৰিয়েটৰ হওক', businessTitle:'ব্যৱসায় যোগ দিয়ক', businessBody:'ব্যৱসায় পঞ্জীয়ন কৰক আৰু প্ৰমোচন পাওক।',
    businessCta:'ব্যৱসায় পঞ্জীয়ন', professionalTitle:'প্ৰফেশ্বনেল / পাৰ্টনাৰ', professionalBody:'প্ৰফেশ্বনেল, ছাত্ৰ আৰু পাৰ্টনাৰ স্বাগতম।',
    joinTitle:'Star Hindisত যোগ দিয়ক', joinOptions: JO(['ক্ৰিয়েটৰ','ব্যৱসায়','প্ৰফেশ্বনেল','ছাত্ৰ','পাৰ্টনাৰ']),
    networkTitle:'Star Hindis নেটৱৰ্ক', networkLink:'মুখ্য Star Hindisলৈ যাওক',
    selectorLabel:'ভাষা নিৰ্বাচন', comingSoon: 'Coming Soon', aboutChannel:'এই চেনেল সম্পৰ্কে',
  },
  seo: { title: 'ষ্টাৰ হিন্দিছ — অসমীয়া চেনেল', description: 'Star Hindis অফিচিয়েল অসমীয়া চেনেল।', keywords: ['Star Hindis','Assamese channel'] },
});

const ar = L({ code:'ar', name:'Arabic', nativeName:'العربية', subdomain:'ar.starhindis.com', nativeBrand:'ستار هنديس', sortOrder:13, rtl:true,
  content: {
    tagline: 'نجوم رقمية في الهند',
    heroTitle: 'ستار هنديس — العربية',
    heroSubtitle: 'كل هندي يصبح نجمًا رقميًا.',
    heroBody: 'هذا هو القناة الرسمية باللغة العربية لـ Star Hindis. هنا ينضم المبدعون والشركات والمتعلمون بلغتهم.',
    nav: { home:'الرئيسية', videos:'فيديوهات', creators:'المبدعون', businesses:'الأعمال', services:'الخدمات', join:'انضم' },
    introTitle:'مقدمة القناة', introComingSoon:'فيديو المقدمة قريباً.',
    socialTitle:'وسائل التواصل', socialComingSoon:'قريباً',
    latestTitle:'أحدث المحتوى', latestSubtitle:'أحدث فيديوهاتنا وتحديثاتنا.',
    creatorsTitle:'فرص للمبدعين', creatorsBody:'ساهم في الفيديو والصوت والترجمة والسيناريو والتحرير والتصميم.',
    creatorRoles:['صانع فيديو','فنان صوتي','مترجم','كاتب سيناريو','محرر فيديو','مصمم جرافيك','مصمم صور مصغرة','صانع محتوى اجتماعي'],
    creatorsCta:'كن مبدعًا', businessTitle:'انضم كعمل', businessBody:'سجل عملك واحصل على ترويج.',
    businessCta:'تسجيل عمل', professionalTitle:'محترف / شريك', professionalBody:'المحترفون والطلاب والشركاء مرحب بهم.',
    joinTitle:'انضم إلى Star Hindis', joinOptions: JO(['مبدع','عمل','محترف','طالب','شريك']),
    networkTitle:'شبكة Star Hindis', networkLink:'انتقل إلى Star Hindis الرئيسي',
    selectorLabel:'اختر اللغة', comingSoon: 'Coming Soon', aboutChannel:'حول هذه القناة',
  },
  seo: { title: 'ستار هنديس — القناة العربية', description: 'القناة الرسمية بالعربية لـ Star Hindis.', keywords: ['Star Hindis','Arabic channel'] },
});

const fr = L({ code:'fr', name:'French', nativeName:'Français', subdomain:'fr.starhindis.com', nativeBrand:'Star Hindis', sortOrder:14,
  content: {
    tagline: 'Étoiles numériques de l\'Inde',
    heroTitle: 'Star Hindis — Français',
    heroSubtitle: 'Chaque Indien devient une étoile numérique.',
    heroBody: 'Ceci est la chaîne officielle en français de Star Hindis. Ici, créateurs, entreprises et apprenants se rejoignent dans leur langue.',
    nav: { home:'Accueil', videos:'Vidéos', creators:'Créateurs', businesses:'Entreprises', services:'Services', join:'Rejoindre' },
    introTitle:'Présentation de la chaîne', introComingSoon:'Vidéo de présentation bientôt disponible.',
    socialTitle:'Réseaux sociaux', socialComingSoon:'Bientôt',
    latestTitle:'Derniers contenus', latestSubtitle:'Nos dernières vidéos et mises à jour.',
    creatorsTitle:'Opportunités pour les créateurs', creatorsBody:'Contribuez en vidéo, voix, traduction, scénario, montage et design.',
    creatorRoles:['Créateur vidéo','Artiste voix','Traducteur','Scénariste','Monteur vidéo','Designer graphique','Designer de miniatures','Créateur social'],
    creatorsCta:'Devenir créateur', businessTitle:'Rejoindre en tant qu\'entreprise', businessBody:'Enregistrez votre entreprise et obtenez une promotion.',
    businessCta:'Enregistrer l\'entreprise', professionalTitle:'Professionnel / Partenaire', professionalBody:'Professionnels, étudiants et partenaires sont les bienvenus.',
    joinTitle:'Rejoindre Star Hindis', joinOptions: JO(['Créateur','Entreprise','Professionnel','Étudiant','Partenaire']),
    networkTitle:'Réseau Star Hindis', networkLink:'Aller au Star Hindis principal',
    selectorLabel:'Choisir la langue', comingSoon: 'Coming Soon', aboutChannel:'À propos de cette chaîne',
  },
  seo: { title: 'Star Hindis — Chaîne française', description: 'Chaîne officielle en français de Star Hindis.', keywords: ['Star Hindis','French channel'] },
});

const de = L({ code:'de', name:'German', nativeName:'Deutsch', subdomain:'de.starhindis.com', nativeBrand:'Star Hindis', sortOrder:15,
  content: {
    tagline: 'Digitale Sterne Indiens',
    heroTitle: 'Star Hindis — Deutsch',
    heroSubtitle: 'Jeder Inder wird ein digitaler Stern.',
    heroBody: 'Dies ist der offizielle deutsche Kanal von Star Hindis. Hier treffen sich Kreative, Unternehmen und Lernende in ihrer Sprache.',
    nav: { home:'Start', videos:'Videos', creators:'Kreative', businesses:'Unternehmen', services:'Dienste', join:'Beitreten' },
    introTitle:'Kanalvorstellung', introComingSoon:'Vorstellungsvideo bald verfügbar.',
    socialTitle:'Soziale Medien', socialComingSoon:'Bald',
    latestTitle:'Neueste Inhalte', latestSubtitle:'Unsere neuesten Videos und Updates.',
    creatorsTitle:'Möglichkeiten für Kreative', creatorsBody:'Beitragen in Video, Voice, Übersetzung, Skript, Schnitt und Design.',
    creatorRoles:['Videokreativer','Synchronsprecher','Übersetzer','Drehbuchautor','Videoeditor','Grafikdesigner','Thumbnail-Designer','Social-Media-Kreativer'],
    creatorsCta:'Kreativer werden', businessTitle:'Als Unternehmen beitreten', businessBody:'Registrieren Sie Ihr Unternehmen und erhalten Sie Promotion.',
    businessCta:'Unternehmen registrieren', professionalTitle:'Profi / Partner', professionalBody:'Profis, Studierende und Partner sind willkommen.',
    joinTitle:'Star Hindis beitreten', joinOptions: JO(['Kreativer','Unternehmen','Profi','Student','Partner']),
    networkTitle:'Star Hindis Netzwerk', networkLink:'Zum Haupt-Star-Hindis',
    selectorLabel:'Sprache wählen', comingSoon: 'Coming Soon', aboutChannel:'Über diesen Kanal',
  },
  seo: { title: 'Star Hindis — Deutscher Kanal', description: 'Offizieller deutscher Kanal von Star Hindis.', keywords: ['Star Hindis','German channel'] },
});

const es = L({ code:'es', name:'Spanish', nativeName:'Español', subdomain:'es.starhindis.com', nativeBrand:'Star Hindis', sortOrder:16,
  content: {
    tagline: 'Estrellas digitales de India',
    heroTitle: 'Star Hindis — Español',
    heroSubtitle: 'Cada indio se convierte en una estrella digital.',
    heroBody: 'Este es el canal oficial en español de Star Hindis. Aquí creadores, empresas y aprendices se unen en su idioma.',
    nav: { home:'Inicio', videos:'Vídeos', creators:'Creadores', businesses:'Empresas', services:'Servicios', join:'Unirse' },
    introTitle:'Presentación del canal', introComingSoon:'Video de presentación próximamente.',
    socialTitle:'Redes sociales', socialComingSoon:'Próximamente',
    latestTitle:'Contenido reciente', latestSubtitle:'Nuestros últimos vídeos y actualizaciones.',
    creatorsTitle:'Oportunidades para creadores', creatorsBody:'Contribuye en video, voz, traducción, guion, edición y diseño.',
    creatorRoles:['Creador de video','Artista de voz','Traductor','Guionista','Editor de video','Diseñador gráfico','Diseñador de miniaturas','Creador social'],
    creatorsCta:'Ser creador', businessTitle:'Unirse como empresa', businessBody:'Registra tu empresa y obtén promoción.',
    businessCta:'Registrar empresa', professionalTitle:'Profesional / Socio', professionalBody:'Profesionales, estudiantes y socios son bienvenidos.',
    joinTitle:'Unirse a Star Hindis', joinOptions: JO(['Creador','Empresa','Profesional','Estudiante','Socio']),
    networkTitle:'Red Star Hindis', networkLink:'Ir al Star Hindis principal',
    selectorLabel:'Elegir idioma', comingSoon: 'Coming Soon', aboutChannel:'Acerca de este canal',
  },
  seo: { title: 'Star Hindis — Canal en español', description: 'Canal oficial en español de Star Hindis.', keywords: ['Star Hindis','Spanish channel'] },
});

const pt = L({ code:'pt', name:'Portuguese', nativeName:'Português', subdomain:'pt.starhindis.com', nativeBrand:'Star Hindis', sortOrder:17,
  content: {
    tagline: 'Estrelas digitais da Índia',
    heroTitle: 'Star Hindis — Português',
    heroSubtitle: 'Cada indiano se torna uma estrela digital.',
    heroBody: 'Este é o canal oficial em português do Star Hindis. Aqui criadores, empresas e aprendizes se unem em seu idioma.',
    nav: { home:'Início', videos:'Vídeos', creators:'Criadores', businesses:'Empresas', services:'Serviços', join:'Participar' },
    introTitle:'Apresentação do canal', introComingSoon:'Vídeo de apresentação em breve.',
    socialTitle:'Redes sociais', socialComingSoon:'Em breve',
    latestTitle:'Conteúdo recente', latestSubtitle:'Nossos vídeos e atualizações mais recentes.',
    creatorsTitle:'Oportunidades para criadores', creatorsBody:'Contribua com vídeo, voz, tradução, roteiro, edição e design.',
    creatorRoles:['Criador de vídeo','Artista de voz','Tradutor','Roteirista','Editor de vídeo','Designer gráfico','Designer de miniaturas','Criador social'],
    creatorsCta:'Ser criador', businessTitle:'Participar como empresa', businessBody:'Registre sua empresa e obtenha promoção.',
    businessCta:'Registrar empresa', professionalTitle:'Profissional / Parceiro', professionalBody:'Profissionais, estudantes e parceiros são bem-vindos.',
    joinTitle:'Participar do Star Hindis', joinOptions: JO(['Criador','Empresa','Profissional','Estudante','Parceiro']),
    networkTitle:'Rede Star Hindis', networkLink:'Ir para o Star Hindis principal',
    selectorLabel:'Escolher idioma', comingSoon: 'Coming Soon', aboutChannel:'Sobre este canal',
  },
  seo: { title: 'Star Hindis — Canal em português', description: 'Canal oficial em português do Star Hindis.', keywords: ['Star Hindis','Portuguese channel'] },
});

const ru = L({ code:'ru', name:'Russian', nativeName:'Русский', subdomain:'ru.starhindis.com', nativeBrand:'Стар Хиндис', sortOrder:18,
  content: {
    tagline: 'Цифровые звёзды Индии',
    heroTitle: 'Стар Хиндис — Русский',
    heroSubtitle: 'Каждый индиец становится цифровой звездой.',
    heroBody: 'Это официальный русскоязычный канал Star Hindis. Здесь создатели, бизнес и обучающиеся объединяются на своём языке.',
    nav: { home:'Главная', videos:'Видео', creators:'Создатели', businesses:'Бизнес', services:'Услуги', join:'Присоединиться' },
    introTitle:'О канале', introComingSoon:'Вводное видео скоро.',
    socialTitle:'Соцсети', socialComingSoon:'Скоро',
    latestTitle:'Новейший контент', latestSubtitle:'Наши последние видео и обновления.',
    creatorsTitle:'Возможности для создателей', creatorsBody:'Вклад в видео, озвучку, перевод, сценарий, монтаж и дизайн.',
    creatorRoles:['Видеокреатор','Диктор','Переводчик','Сценарист','Видеомонтажёр','Графический дизайнер','Дизайнер превью','SMM-креатор'],
    creatorsCta:'Стать создателем', businessTitle:'Присоединиться как бизнес', businessBody:'Зарегистрируйте бизнес и получите продвижение.',
    businessCta:'Регистрация бизнеса', professionalTitle:'Профессионал / Партнёр', professionalBody:'Профессионалы, студенты и партнёры приветствуются.',
    joinTitle:'Присоединиться к Star Hindis', joinOptions: JO(['Создатель','Бизнес','Профессионал','Студент','Партнёр']),
    networkTitle:'Сеть Star Hindis', networkLink:'Перейти на главный Star Hindis',
    selectorLabel:'Выбрать язык', comingSoon: 'Coming Soon', aboutChannel:'О канале',
  },
  seo: { title: 'Стар Хиндис — Русский канал', description: 'Официальный русскоязычный канал Star Hindis.', keywords: ['Star Hindis','Russian channel'] },
});

const zh = L({ code:'zh', name:'Chinese', nativeName:'中文', subdomain:'zh.starhindis.com', nativeBrand:'斯塔尔·欣迪斯', sortOrder:19,
  content: {
    tagline: '印度的数字之星',
    heroTitle: '斯塔尔·欣迪斯 — 中文',
    heroSubtitle: '每位印度人都能成为数字之星。',
    heroBody: '这是 Star Hindis 的官方中文频道。创作者、企业与学习者在此以自己的语言加入。',
    nav: { home:'首页', videos:'视频', creators:'创作者', businesses:'企业', services:'服务', join:'加入' },
    introTitle:'频道介绍', introComingSoon:'频道介绍视频即将上线。',
    socialTitle:'社交媒体', socialComingSoon:'即将上线',
    latestTitle:'最新内容', latestSubtitle:'我们最新的视频与更新。',
    creatorsTitle:'创作者机会', creatorsBody:'在视频、配音、翻译、脚本、剪辑与设计方面贡献。',
    creatorRoles:['视频创作者','配音演员','翻译','编剧','视频剪辑师','平面设计师','缩略图设计师','社交媒体创作者'],
    creatorsCta:'成为创作者', businessTitle:'企业加入', businessBody:'注册企业并获得推广。',
    businessCta:'注册企业', professionalTitle:'专业人士 / 合作伙伴', professionalBody:'欢迎专业人士、学生与合作伙伴。',
    joinTitle:'加入 Star Hindis', joinOptions: JO(['创作者','企业','专业人士','学生','合作伙伴']),
    networkTitle:'Star Hindis 网络', networkLink:'前往主站 Star Hindis',
    selectorLabel:'选择语言', comingSoon: 'Coming Soon', aboutChannel:'关于此频道',
  },
  seo: { title: '斯塔尔·欣迪斯 — 中文频道', description: 'Star Hindis 官方中文频道。', keywords: ['Star Hindis','Chinese channel'] },
});

const ja = L({ code:'ja', name:'Japanese', nativeName:'日本語', subdomain:'ja.starhindis.com', nativeBrand:'スター・ヒンディス', sortOrder:20,
  content: {
    tagline: 'インドのデジタルスター',
    heroTitle: 'スター・ヒンディス — 日本語',
    heroSubtitle: 'すべてのインド人がデジタルスターになる。',
    heroBody: 'こちらは Star Hindis の公式日本語チャンネルです。クリエイター、企業、学習者がそれぞれの言語で参加します。',
    nav: { home:'ホーム', videos:'動画', creators:'クリエイター', businesses:'ビジネス', services:'サービス', join:'参加' },
    introTitle:'チャンネル紹介', introComingSoon:'チャンネル紹介動画は近日公開。',
    socialTitle:'ソーシャルメディア', socialComingSoon:'近日公開',
    latestTitle:'最新コンテンツ', latestSubtitle:'最新の動画と更新情報。',
    creatorsTitle:'クリエイターの機会', creatorsBody:'動画、音声、翻訳、脚本、編集、デザインに貢献できます。',
    creatorRoles:['動画クリエイター','ボイスアーティスト','翻訳者','脚本家','動画編集者','グラフィックデザイナー','サムネイルデザイナー','SNSクリエイター'],
    creatorsCta:'クリエイターになる', businessTitle:'ビジネスとして参加', businessBody:'ビジネスを登録してプロモーションを受けましょう。',
    businessCta:'ビジネス登録', professionalTitle:'プロフェッショナル / パートナー', professionalBody:'プロ、学生、パートナーを歓迎します。',
    joinTitle:'Star Hindis に参加', joinOptions: JO(['クリエイター','ビジネス','プロフェッショナル','学生','パートナー']),
    networkTitle:'Star Hindis ネットワーク', networkLink:'メインの Star Hindis へ',
    selectorLabel:'言語を選択', comingSoon: 'Coming Soon', aboutChannel:'このチャンネルについて',
  },
  seo: { title: 'スター・ヒンディス — 日本語チャンネル', description: 'Star Hindis 公式日本語チャンネル。', keywords: ['Star Hindis','Japanese channel'] },
});

const tr = L({ code:'tr', name:'Turkish', nativeName:'Türkçe', subdomain:'tr.starhindis.com', nativeBrand:'Star Hindis', sortOrder:21,
  content: {
    tagline: 'Hindistan\'ın Dijital Yıldızları',
    heroTitle: 'Star Hindis — Türkçe',
    heroSubtitle: 'Her Hintli bir dijital yıldız olur.',
    heroBody: 'Bu, Star Hindis\'in resmi Türkçe kanalıdır. Burada içerik üreticileri, işletmeler ve öğrenenler kendi dillerinde bir araya gelir.',
    nav: { home:'Ana Sayfa', videos:'Videolar', creators:'İçerik Üreticileri', businesses:'İşletmeler', services:'Hizmetler', join:'Katıl' },
    introTitle:'Kanal tanıtımı', introComingSoon:'Kanal tanıtım videosu yakında.',
    socialTitle:'Sosyal medya', socialComingSoon:'Yakında',
    latestTitle:'En yeni içerik', latestSubtitle:'En son videolarımız ve güncellemeler.',
    creatorsTitle:'İçerik üreticileri için fırsatlar', creatorsBody:'Video, ses, çeviri, senaryo, kurgu ve tasarıma katkıda bulunun.',
    creatorRoles:['Video içerik üreticisi','Ses sanatçısı','Çevirmen','Senarist','Video editörü','Grafik tasarımcı','Küçük resim tasarımcısı','Sosyal medya içerik üreticisi'],
    creatorsCta:'İçerik üreticisi ol', businessTitle:'İşletme olarak katıl', businessBody:'İşletmenizi kaydedin ve tanıtım alın.',
    businessCta:'İşletme kaydı', professionalTitle:'Profesyonel / Ortak', professionalBody:'Profesyoneller, öğrenciler ve ortaklar hoş geldiniz.',
    joinTitle:'Star Hindis\'e katıl', joinOptions: JO(['İçerik üreticisi','İşletme','Profesyonel','Öğrenci','Ortak']),
    networkTitle:'Star Hindis Ağı', networkLink:'Ana Star Hindis\'e git',
    selectorLabel:'Dil seç', comingSoon: 'Coming Soon', aboutChannel:'Bu kanal hakkında',
  },
  seo: { title: 'Star Hindis — Türkçe Kanal', description: 'Star Hindis resmi Türkçe kanalı.', keywords: ['Star Hindis','Turkish channel'] },
});

export const languages: LanguageConfig[] = [
  hi, ur, te, ta, kn, ml, bn, mr, pa, gu, or_, as, ar, fr, de, es, pt, ru, zh, ja, tr,
];

export function getLanguage(code: string): LanguageConfig | undefined {
  return languages.find((l) => l.code === code && l.enabled);
}

export function getLanguageByHost(host: string): LanguageConfig | undefined {
  const hostname = host.split(':')[0].toLowerCase();
  // subdomain of starhindis.com
  const m = hostname.match(/^([a-z]{2})\.starhindis\.com$/);
  if (m) return getLanguage(m[1]);
  // local dev: <code>.localhost
  const m2 = hostname.match(/^([a-z]{2})\.localhost$/);
  if (m2) return getLanguage(m2[1]);
  return undefined;
}

export const LANGUAGE_CODES = languages.map((l) => l.code);

export const MAIN_HOSTS = new Set(['starhindis.com', 'www.starhindis.com', 'localhost', '127.0.0.1']);
