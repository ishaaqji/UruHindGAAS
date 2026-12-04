export type Channel = {
  code: string;
  name: string;
  native: string;
  rtl?: boolean;
};

export const channels: Channel[] = [
  { code: 'hi', name: 'Hindi', native: 'स्टार हिंदीस' },
  { code: 'ur', name: 'Urdu', native: 'اسٹار ہندیس', rtl: true },
  { code: 'te', name: 'Telugu', native: 'స్టార్ హిందీస్' },
  { code: 'ta', name: 'Tamil', native: 'ஸ்டார் ஹிந்தீஸ்' },
  { code: 'kn', name: 'Kannada', native: 'ಸ್ಟಾರ್ ಹಿಂದೀಸ್' },
  { code: 'ml', name: 'Malayalam', native: 'സ്റ്റാർ ഹിന്ദീസ്' },
  { code: 'bn', name: 'Bengali', native: 'স্টার হিন্দিস' },
  { code: 'mr', name: 'Marathi', native: 'स्टार हिंदीस' },
  { code: 'pa', name: 'Punjabi', native: 'ਸਟਾਰ ਹਿੰਦੀਸ' },
  { code: 'gu', name: 'Gujarati', native: 'સ્ટાર હિંદીસ' },
  { code: 'or', name: 'Odia', native: 'ସ୍ଟାର ହିନ୍ଦୀସ' },
  { code: 'as', name: 'Assamese', native: 'ষ্টাৰ হিন্দিস' },
  { code: 'ar', name: 'Arabic', native: 'ستار هندیس', rtl: true },
  { code: 'fr', name: 'French', native: 'Star Hindis' },
  { code: 'de', name: 'German', native: 'Star Hindis' },
  { code: 'es', name: 'Spanish', native: 'Star Hindis' },
  { code: 'pt', name: 'Portuguese', native: 'Star Hindis' },
  { code: 'ru', name: 'Russian', native: 'Стар Хиндис' },
  { code: 'zh', name: 'Chinese', native: '斯塔尔·欣迪斯' },
  { code: 'ja', name: 'Japanese', native: 'スター・ヒンディス' },
  { code: 'tr', name: 'Turkish', native: 'Star Hindis' },
];

export const creatorRoles = [
  'Video creators',
  'Voice artists',
  'Translators',
  'Script writers',
  'Video editors',
  'Graphic designers',
  'Thumbnail designers',
  'Social media creators',
  'Regional-language creators',
];

export const businessTypes = [
  'Manufacturers',
  'Importers',
  'Exporters',
  'Distributors',
  'Dealers',
  'Retailers',
  'Service providers',
  'Startups',
  'Professionals',
  'Local businesses',
];

export const services = [
  { title: 'Digital marketing', desc: 'Campaign planning, social media and performance marketing for Indian audiences.' },
  { title: 'Video production', desc: 'End-to-end video creation, from concept and scripting to final edit.' },
  { title: 'Content creation', desc: 'Multilingual content for channels, brands and communities.' },
  { title: 'Translation', desc: 'Accurate translation across Indian and international languages.' },
  { title: 'Voice-over', desc: 'Professional voice talent in multiple languages and tones.' },
  { title: 'Graphic design', desc: 'Brand visuals, creatives and marketing assets.' },
  { title: 'Social media management', desc: 'Daily management, scheduling and community engagement.' },
  { title: 'Brand promotion', desc: 'Strategic promotion across Star Hindis channels and partners.' },
  { title: 'Business promotion', desc: 'Visibility and lead generation for products and services.' },
  { title: 'Creator services', desc: 'Tools and support that help creators publish and grow.' },
  { title: 'Website & digital services', desc: 'Websites, landing pages and digital presence setup.' },
];

export const academyTopics = [
  { title: 'Digital skills', desc: 'Foundational digital literacy for the modern creator and business owner.' },
  { title: 'Content creation', desc: 'Plan, shoot and publish content that connects with audiences.' },
  { title: 'AI tools', desc: 'Practical AI workflows for writing, design and video.' },
  { title: 'Video editing', desc: 'Editing techniques from basics to advanced storytelling.' },
  { title: 'Graphic design', desc: 'Visual communication, layout and brand identity.' },
  { title: 'Digital marketing', desc: 'SEO, social media and growth fundamentals.' },
  { title: 'Social media', desc: 'Platform strategy, consistency and community building.' },
  { title: 'Business education', desc: 'Branding, sales and operations for small businesses.' },
];

export const joinOptions = [
  { value: 'creator', label: 'Creator' },
  { value: 'business', label: 'Business' },
  { value: 'professional', label: 'Professional' },
  { value: 'student', label: 'Student' },
  { value: 'partner', label: 'Partner' },
];