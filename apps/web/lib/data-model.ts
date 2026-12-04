// Future-ready data model for Star Hindis language channels.
// Persistence is not implemented yet; these types define the contract so a
// database/API can be added without changing the application architecture.

export type LanguageChannel = {
  id: string;
  languageCode: string;
  languageName: string;
  nativeLanguageName: string;
  subdomain: string;
  nativeStarHindisName: string;
  youtubeUrl?: string;
  youtubeChannelId?: string;
  facebookUrl?: string;
  instagramUrl?: string;
  threadsUrl?: string;
  whatsappUrl?: string;
  introductionVideoUrl?: string;
  description: string;
  logo?: string;
  enabled: boolean;
  sortOrder: number;
  seoTitle?: string;
  seoDescription?: string;
};

export type SocialAccount = {
  id: string;
  languageCode: string;
  platform: 'youtube' | 'facebook' | 'instagram' | 'threads' | 'whatsapp';
  url: string;
  verified: boolean;
};

export type YouTubeChannel = {
  id: string;
  languageCode: string;
  channelId: string;
  channelUrl: string;
};

export type IntroductionVideo = {
  id: string;
  languageCode: string;
  title: string;
  url: string;
  videoId?: string;
};

export type ChannelContent = {
  id: string;
  languageCode: string;
  section: string;
  key: string;
  value: string;
};

export type CreatorApplication = {
  id: string;
  languageCode: string;
  languageName: string;
  subdomain: string;
  membershipType: 'creator';
  name: string;
  email: string;
  phone?: string;
  role?: string;
  portfolio?: string;
  consent: boolean;
  timestamp: string;
};

export type BusinessApplication = {
  id: string;
  languageCode: string;
  languageName: string;
  subdomain: string;
  membershipType: 'business';
  businessName: string;
  contactPerson?: string;
  email: string;
  phone?: string;
  location?: string;
  businessCategory?: string;
  websiteUrl?: string;
  description?: string;
  consent: boolean;
  timestamp: string;
};

export type ProfessionalApplication = {
  id: string;
  languageCode: string;
  languageName: string;
  subdomain: string;
  membershipType: 'professional' | 'student' | 'partner';
  name: string;
  email: string;
  phone?: string;
  location?: string;
  organization?: string;
  details?: string;
  consent: boolean;
  timestamp: string;
};

export type Application =
  | CreatorApplication
  | BusinessApplication
  | ProfessionalApplication;
