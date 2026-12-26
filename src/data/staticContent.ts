import type { DignitaryMessage, EmergencyGroup, FaqItem, Hostel, Language } from '../types';

export const OFFICIAL_MESSAGES: DignitaryMessage[] = [
  {
    id: 'vc-bhu',
    name: 'Prof. Ajit Kumar Chaturvedi',
    designation: 'Vice Chancellor',
    organization: 'Banaras Hindu University, Varanasi - 221005, U.P., India',
    contactLines: ['T: +91(542) 2368938', 'E: vc@bhu.ac.in', 'W: www.bhu.ac.in'],
    photo: '/assets/aistudio/ajit_kumar_chaturvedi_46c0f8f4.jpg',
    paragraphs: [
      "It gives me immense pleasure that Banaras Hindu University is hosting the 'Kashi Yuva Mahotsav' 40th Inter University North-Central Zone Youth Festival (UNIFEST) 2026-27, under the aegis of the Association of Indian Universities (AIU), New Delhi, from 6th to 10th January, 2027.",
      "Youth are the architects of a nation's future, and their creativity, energy, and vision are essential for building a progressive, inclusive, and vibrant society. Cultural festivals such as UNIFEST provide a unique platform for young minds to explore their creative potential, celebrate India's rich cultural diversity, and develop values of leadership, mutual respect, and collective responsibility.",
      "Banaras Hindu University, founded on the visionary ideals of Mahamana Pandit Madan Mohan Malaviya, has always stood for the harmonious development of intellect, character, creativity, and human values. Rooted in India's rich civilizational heritage while embracing contemporary aspirations, the University remains committed to nurturing enlightened, responsible, and socially conscious citizens. Hosting this prestigious festival is an opportunity to reaffirm our commitment to the holistic development of youth and to the promotion of India's cultural heritage.",
      'I firmly believe that meaningful cultural engagement strengthens the spirit of unity in diversity and inspires young people to become ambassadors of peace, harmony, and national integration. May this festival kindle new ideas, encourage creative excellence, and strengthen the bonds of friendship among the participating universities.',
      'I extend my heartfelt greetings and best wishes to the Association of Indian Universities, all participating universities, faculty members, delegates, talented participants, and the organizing committee. I sincerely appreciate their collective efforts in making this significant event possible.',
      "May 'Kashi Yuva Mahotsav' 2026-27 be a grand success and leave behind cherished memories, enduring friendships, and renewed inspiration among the youth of our nation.",
      'I wish all participants a rewarding, enriching, and memorable experience!',
    ],
  },
  {
    id: 'president-aiu',
    name: 'Prof. Vinay Kumar Pathak',
    designation: 'President, AIU & Vice Chancellor, CSJM University, Kanpur (UP)',
    organization: 'Association of Indian Universities, AIU House, 16, Comrade Indrajit Gupta Marg (Kotla Marg), New Delhi-110 002',
    contactLines: [],
    photo: '/assets/aistudio/vinay_kumar_pathak_faeb3783.jpg',
    paragraphs: [
      "AIU's Inter University Youth Festivals (UNIFESTs) serve as a vibrant platform for the expression of creativity, talent and innovation among our young minds. It is a time when the energy and enthusiasm of the youth take center stage, showcasing the incredible potential that resides within each one of you. This festival is not merely an event; it is a testament to the vitality and dynamism that characterize our young student's community. AIU has been annually organizing the Inter-University Youth Festivals (UNIFEST's) at the zonal and national levels, where a large number of students from member universities participate.",
      "It provides an opportunity to celebrate Bharat's rich cultural diversity, fostering a sense of unity and understanding among students from various backgrounds. The festival gives youth a platform to showcase their creative skills, encouraging appreciation and support for one another's unique abilities.",
      "AIU's 40th Inter-University North Central Zone Youth Festival (UNIFEST) is being hosted by the Banaras Hindu University, Varanasi. I encourage all the participants to actively participate. Embrace the spirit of collaboration, support fellow students, and take pride in being part of AIU's Youth Affairs community that values creativity, diversity and growth.",
      'I hereby convey my best wishes to the Vice Chancellor and to the organizing team, volunteers of the host University and participants from the North Central Zone member universities. I wish you all a joyous and successful Youth Festival Experience!',
    ],
  },
  {
    id: 'sg-aiu',
    name: 'Dr. (Mrs.) Pankaj Mittal',
    designation: 'Secretary General, AIU (Former Vice Chancellor, BPS Women University, Haryana)',
    organization: 'Association of Indian Universities, AIU House, 16, Comrade Indrajit Gupta Marg (Kotla Marg), New Delhi-110 002',
    contactLines: [],
    photo: '/assets/aistudio/pankaj_mittal_5df5d7c0.jpg',
    paragraphs: [
      "It gives me immense pleasure to congratulate Banaras Hindu University, Varanasi on being entrusted with the prestigious responsibility of hosting the AIU's 40th Inter-University North Central Zone Youth Festival, scheduled to be held from 6th to 10th January 2027.",
      'The Inter-University Youth Festival is a vibrant platform that celebrates the creativity, talent, cultural diversity, and artistic excellence of young minds from universities across the country. Such events play a significant role in fostering cultural exchange, promoting mutual understanding, and strengthening the spirit of unity, collaboration, and national integration among students.',
      'I am confident that Banaras Hindu University, Varanasi with its commitment to academic excellence and holistic student development, will organise the festival with great enthusiasm and professionalism, providing a memorable and enriching experience to all participating universities and students.',
      'I extend my best wishes to the University, the organising team, and all the participants for the grand success of this prestigious event. May the festival inspire young talents to explore their creative potential and contribute meaningfully to the cultural vibrancy and progress of our nation.',
      'With best wishes for a grand success!',
    ],
  },
  {
    id: 'registrar-bhu',
    name: 'Rajan Srivastava',
    designation: 'Registrar',
    organization: 'Banaras Hindu University, Varanasi - 221005, U.P., India',
    contactLines: ['T: 0542-2368558', 'E: registrar@bhu.ac.in', 'W: www.bhu.ac.in'],
    photo: '/assets/aistudio/rajan_srivastava_2d24f443.jpg',
    paragraphs: [
      "It is a matter of immense pride and pleasure that Banaras Hindu University (A Central University), Varanasi, Uttar Pradesh, is hosting the 'Kashi Yuva Mahotsav' 40th Inter-University North-Central Zone Youth Festival (UNIFEST) 2026-27 of the Association of Indian Universities (AIU), New Delhi, from 6th to 10th January, 2027.",
      "'Kashi Yuva Mahotsav' is much more than a cultural celebration; it is a vibrant confluence of talent, creativity, intellect, and youthful aspirations. Through its 28 diverse events encompassing Music, Dance, Theatre, Fine Arts, and Literary activities, the festival provides an enriching platform for students from various universities to showcase their talents, exchange ideas, develop leadership qualities, and build lasting bonds of friendship and mutual understanding.",
      "Banaras Hindu University has always been committed to nurturing young minds through academic excellence, cultural enrichment, and holistic development. Hosting this prestigious festival is a wonderful opportunity for the University to reaffirm its commitment to promoting India's rich cultural heritage, encouraging creative expression, and fostering a spirit of unity in diversity among the youth.",
      'I am confident that the festival will provide an inspiring and memorable experience to all participating students, faculty members, and delegates. I also sincerely appreciate the efforts of the Association of Indian Universities and the organizing committee in bringing together young talents from different institutions on a common platform.',
      "I extend my warm greetings and best wishes to all participating universities, delegates, participants, and organizers. May 'Kashi Yuva Mahotsav' 2026-27 be a grand success and serve as a celebration of creativity, camaraderie, cultural diversity, and the boundless potential of India's youth.",
      "With best wishes for the grand success of 'Kashi Yuva Mahotsav' 2026-27.",
    ],
  },
  {
    id: 'js-aiu',
    name: 'Dr. Alok Kumar Mishra',
    designation: 'Joint Secretary (Post-Doc. AIIMS, Ph.D Psy., LLM U.K., MBA IIM)',
    organization: 'Association of Indian Universities, AIU House, 16, Comrade Indrajit Gupta Marg (Kotla Marg), New Delhi-110 002',
    contactLines: [],
    photo: '/assets/aistudio/alok_kumar_mishra_f383bb8b.jpg',
    paragraphs: [
      "It gives me immense pleasure to extend my warm greetings to all participants of the AIU's 40th Inter-University North Central Zone Youth Festival (UNIFEST) 2026-27 to be hosted by Banaras Hindu University (BHU), Varanasi.",
      'UNIFEST celebrates the creativity, talent, and leadership of our youth while fostering cultural appreciation, teamwork, and national integration. It provides a vibrant platform for students to showcase their abilities, build friendships, and develop into confident and responsible citizens.',
      'The timeless wisdom of the Bhagavad Gita inspires us: "कर्मण्येवाधिकारस्ते मा फलेषु कदाचन।" — श्रीमद्भगवद्गीता 2.47 ("Let us focus on sincere action and dedicated effort.")',
      'Guided by the Indian ideal of वसुधैव कुटुम्बकम् — "The world is one family" — may this festival strengthen unity, mutual respect, and appreciation of Bharat\'s rich cultural heritage.',
      '"संगच्छध्वं संवदध्वं सं वो मनांसि जानताम्।" — ऋग्वेद 10.191.2. Let us move together and unite our minds.',
      'I extend my heartfelt best wishes to all participants, Banaras Hindu University (BHU), Varanasi and the organising team. May UNIFEST 2026-27 inspire our youth to dream boldly, create fearlessly, and contribute meaningfully towards Viksit Bharat @2047.',
      'May this festival be a memorable celebration of creativity, friendship, cultural harmony, and excellence!',
    ],
  },
  {
    id: 'head-it-aiu',
    name: 'Shivam Dixit',
    designation: 'Head IT & Youth Affairs (Addl. Duties)',
    organization: 'Association of Indian Universities, AIU House, 16, Comrade Indrajit Gupta Marg (Kotla Marg), New Delhi-110 002',
    contactLines: [],
    photo: '/assets/aistudio/shivam_dixit_1e8d166c.jpg',
    paragraphs: [
      "It is a matter of great honour and pleasure to invite you on the occasion of the AIU's 40th Inter-University North Central Zone Youth Festival (UNIFEST) 2026-27, being hosted by Banaras Hindu University, Varanasi from 6th to 10th January 2027.",
      "UNIFEST reflects AIU's continued commitment to the holistic development of university students beyond academics. It provides a valuable platform for nurturing leadership, confidence, teamwork, discipline and a spirit of healthy competition. By bringing together students from diverse universities and backgrounds, the festival strengthens institutional bonds, promotes national integration and encourages young people to become responsible citizens and active contributors to nation-building.",
      "In keeping with AIU's commitment to excellence and continuous improvement, certain amendments to the rules and regulations governing Youth Affairs events have been introduced from the current session with the objective of enhancing transparency, ensure fairness and consistency, and improve the overall quality and management of these events.",
      'I extend my heartfelt best wishes to all participating students, Banaras Hindu University, Varanasi and the entire organising team for the grand success of this prestigious festival.',
      "May UNIFEST 2026-27 be a memorable celebration of youth, unity, excellence and the boundless potential of Bharat's young generation!",
    ],
  },
  {
    id: 'dos-bhu',
    name: 'Prof. Ranjan Kumar Singh',
    designation: 'Dean of Students & Organizing Secretary',
    organization: 'Banaras Hindu University, Varanasi',
    contactLines: ['T: 9453040923', 'E: dean_students@bhu.ac.in', 'W: www.bhu.ac.in'],
    photo: '/assets/aistudio/ranjan_kumar_singh_d29bb5c6.jpg',
    paragraphs: [
      "Invitation from the Dean of Students & Organising Secretary, 'Kashi Yuva Mahotsav' - the AIU's 40th Inter-university North Central Zone Youth Festival 2026-27 (UNIFEST)",
      "I am happy to invite universities from across the North-Central Zone to participate in 'Kashi Yuva Mahotsav' - AIU's 40th Inter-university North Central Zone Youth Festival 2026-27 (UNIFEST), being hosted by Banaras Hindu University, Varanasi, under the aegis of the Association of Indian Universities (AIU), New Delhi, from 6th to 10th January, 2027.",
      "Youth is the embodiment of energy, creativity, enthusiasm, and aspirations. Cultural festivals provide a unique platform for young minds to showcase their talents, express their creativity, develop leadership qualities, and celebrate the richness of India's diverse cultural heritage.",
      'Featuring 28 events across Music, Dance, Theatre, Fine Arts, and Literary activities, Kashi Yuva Mahotsav promises to be a vibrant confluence of talent, ideas, cultures, and creativity. Beyond competitions, it will offer an opportunity to forge friendships, exchange experiences, and strengthen the spirit of unity and fraternity among students from different universities.',
      'I warmly invite all participating universities to send their talented student contingents and become an integral part of this celebration of youth and culture. Your enthusiastic participation will make this festival truly memorable and enriching.',
      'We look forward to welcoming you to the historic and culturally vibrant city of Varanasi and the inspiring campus of Banaras Hindu University.',
      'Come, showcase your talent, celebrate diversity, forge friendships, and be a part of an unforgettable cultural journey!',
      "I wish all participating universities and students a wonderful experience and extend my best wishes for the grand success of 'Kashi Yuva Mahotsav' - UNIFEST 2026-27.",
    ],
  },
];

export const HOSTELS: Hostel[] = [
  { id: 'birla_a', name: 'Birla A Hostel', imageUrl: '/assets/aistudio/hostel_birla_f50881ae.jpg', mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Birla+A+Hostel+BHU+Varanasi' },
  { id: 'birla_c', name: 'Birla C Hostel', imageUrl: '/assets/aistudio/hostel_birla_f50881ae.jpg', mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Birla+C+Hostel+BHU+Varanasi' },
  { id: 'svbp', name: 'Sardar Vallabhbhai Patel (SVBP) Hostel', imageUrl: '/assets/aistudio/hostel_svbp_e1ae7aba.webp', mapsUrl: 'https://www.google.com/maps/search/?api=1&query=SVBP+Hostel+BHU+Varanasi' },
  { id: 'and', name: 'Acharya Narendra Dev (AND) Hostel', imageUrl: '/assets/aistudio/hostel_and_1b62e63a.jpg', mapsUrl: 'https://www.google.com/maps/search/?api=1&query=AND+Hostel+BHU+Varanasi' },
  { id: 'rrmr', name: 'Raja Ram Mohan Roy (RRMR) Hostel', imageUrl: '/assets/aistudio/hostel_rrmr_4a53bcb5.jpg', mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Raja+Ram+Mohan+Roy+Hostel+BHU' },
  { id: 'bhabha', name: 'Bhabha Hostel', imageUrl: '/assets/aistudio/hostel_bhabha_952973fe.jpg', mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Bhabha+Hostel+BHU+Varanasi' },
  { id: 'brajnath', name: 'Pandit Brajnath Hostel', imageUrl: '/assets/aistudio/hostel_brajnath_c6091b5f.webp', mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Pt+Brajnath+Hostel+BHU' },
  { id: 'new_intl_boys', name: 'New International Boys Hostel', imageUrl: '/assets/aistudio/hostel_new_intl_boys_3fc0c275.webp', mapsUrl: 'https://www.google.com/maps/search/?api=1&query=New+International+Boys+Hostel+BHU' },
  { id: 'moona_devi', name: 'Moona Devi Hostel', imageUrl: '/assets/aistudio/hostel_moona_devi_de4316bb.webp', mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Moona+Devi+Hostel+BHU' },
  { id: 'new_pg_girls', name: 'New Postgraduate Girls Hostel', imageUrl: '/assets/aistudio/hostel_new_pg_girls_5f194a33.jpg', mapsUrl: 'https://www.google.com/maps/search/?api=1&query=New+PG+Girls+Hostel+BHU' },
  { id: 'nursing', name: 'Nursing Hostel', imageUrl: '', mapsUrl: 'https://maps.app.goo.gl/3aXgJNcGLgA3Gq9M8' },
];

export const VENUE_PHOTOS: Record<string, string> = {
  swatantrata_bhawan: '/assets/aistudio/venue_swatantrata_bhawan_29e4f8f8.jpg',
  pt_onkar_nath_thakur_prekshagrih: '/assets/aistudio/venue_onkar_nath_21bf79da.jpg',
  faculty_lounge_faculty_of_law: '/assets/aistudio/venue_faculty_of_law_05ff92e3.jpg',
  faculty_of_visual_arts: '/assets/aistudio/venue_visual_arts_4c8a5e18.jpg',
  k_n_udupa_auditorium: '/assets/aistudio/venue_k_n_udupa_c11a1bd0.webp',
};

export const GALLERY_LOCAL_PHOTOS: Record<string, string> = {
  bhu_hero: '/assets/aistudio/desktop_f9cb57b1.jpg',
  '/images/venues/venue_swatantrata_bhawan.jpg': '/assets/aistudio/venue_swatantrata_bhawan_29e4f8f8.jpg',
  '/images/venues/venue_onkar_nath.jpg': '/assets/aistudio/venue_onkar_nath_21bf79da.jpg',
};

export const BHU_EMERGENCY_GROUPS: EmergencyGroup[] = [
  { title: '1. Chief Proctor Office, BHU', phones: ['0542 2369 134', '0542 2369 242', '+91 88872 55334'] },
  { title: '2. B.H.U. Control Room', phones: ['0542 2369 242'] },
  { title: '3. S.S.H. Emergency Ward', phones: ['0542 2309 308', '0542 2309 309'] },
  { title: '4. Ambulance BHU', phones: ['0542 2369 088', '0542 2369 033'] },
];

export const FAQ_ITEMS: Record<Language, FaqItem[]> = {
  en: [
    {
      q: 'When and where is Kashi Yuva Mahotsav 2027 held?',
      a: 'From 6th to 10th January 2027 at Banaras Hindu University (BHU), Varanasi, Uttar Pradesh, under the aegis of the Association of Indian Universities (AIU).',
    },
    {
      q: 'Do participants or visitors need to create an account?',
      a: 'No. All schedules, events, venues, notices, gallery photos, accommodation details, and helpline numbers are freely accessible without signing in. Only authorised festival staff sign in to manage updates.',
    },
    {
      q: 'Can I use this guide without a strong connection on campus?',
      a: 'Yes. All bundled festival data (events, venues, contacts, rules, and hostel list) is built directly into the app for fast loading. Live updates sync automatically when connected.',
    },
    {
      q: 'How do I save events and get reminders?',
      a: 'Open any competition and tap "Save to Schedule" to keep it in Settings → My Schedule. Tap "Add to calendar (.ics)" to download a calendar file with Asia/Kolkata timezone reminders.',
    },
    {
      q: 'How does Lost & Found work?',
      a: 'Anyone can report a lost or found item. Open lost-item reports appear publicly without reporter names or phone numbers; found items and contact details are visible only to authorised festival staff.',
    },
    {
      q: 'Where can I read the complete rules and eligibility criteria?',
      a: 'Open Help → Rules & Info for the complete summary of eligibility, contingent rules, accommodation, medical, discipline, and appeals.',
    },
  ],
  hi: [
    {
      q: 'काशी युवा महोत्सव 2027 कब और कहाँ आयोजित हो रहा है?',
      a: '6 से 10 जनवरी 2027 तक काशी हिन्दू विश्वविद्यालय (BHU), वाराणसी, उत्तर प्रदेश में भारतीय विश्वविद्यालय संघ (AIU) के तत्वावधान में।',
    },
    {
      q: 'क्या प्रतिभागियों या आगंतुकों को खाता बनाने की आवश्यकता है?',
      a: 'नहीं। सभी कार्यक्रम, प्रतियोगिताएँ, स्थल, सूचनाएँ, गैलरी, आवास और संपर्क नंबर बिना लॉगिन के उपलब्ध हैं। केवल अधिकृत स्टाफ़ अपडेट प्रबंधित करने के लिए लॉगिन करते हैं।',
    },
    {
      q: 'क्या यह मार्गदर्शिका परिसर में कम इंटरनेट पर भी काम करेगी?',
      a: 'हाँ। मुख्य महोत्सव डेटा (कार्यक्रम, स्थल, संपर्क, नियम और छात्रावास सूची) सीधे ऐप में सहेजा गया है। इंटरनेट मिलने पर लाइव अपडेट अपने आप सिंक होते हैं।',
    },
    {
      q: 'मैं प्रतियोगिताओं को सहेजकर रिमाइंडर कैसे पाऊँ?',
      a: 'किसी भी प्रतियोगिता को खोलकर "समय-सारणी में सहेजें" पर टैप करें। कैलेंडर रिमाइंडर के लिए "कैलेंडर में जोड़ें (.ics)" पर टैप कर फ़ाइल डाउनलोड करें।',
    },
    {
      q: 'खोया-पाया सेवा कैसे काम करती है?',
      a: 'कोई भी व्यक्ति खोई या मिली वस्तु की रिपोर्ट कर सकता है। खोए सामान की रिपोर्ट बिना नाम और फ़ोन नंबर के सार्वजनिक दिखती है; मिले सामान व संपर्क विवरण केवल अधिकृत स्टाफ़ को दिखते हैं।',
    },
    {
      q: 'संपूर्ण नियम और पात्रता कहाँ पढ़ें?',
      a: 'संपूर्ण सारांश के लिए सहायता → नियम व जानकारी खोलें।',
    },
  ],
};

export function getVenuePhotoUrl(venueId: string): string {
  return VENUE_PHOTOS[venueId] || '';
}

export function resolveGalleryImage(imageKey: string): string {
  const key = String(imageKey || '').trim();
  if (!key) return '';
  if (GALLERY_LOCAL_PHOTOS[key]) return GALLERY_LOCAL_PHOTOS[key];
  if (VENUE_PHOTOS[key]) return VENUE_PHOTOS[key];
  if (key.startsWith('/') || key.startsWith('https://')) return key;
  return '';
}

export function getInitials(name: string): string {
  const cleaned = name
    .replace(/^(Prof\.|Dr\.|Shri|Ms\.|Mrs\.)\s*/gi, '')
    .replace(/\(.*?\)/g, '')
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'KY';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
