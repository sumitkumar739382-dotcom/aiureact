export const PARTICIPATING_UNIVERSITIES: readonly string[] = [
  'Aligarh Muslim University',
  'Amity University Uttar Pradesh',
  'Apeejay Stya University, Gurugram',
  'Banaras Hindu University',
  'Bhagat Phool Singh Mahila Vishwavidyalaya, Sonipat',
  'Bhatkhande Music Institute, Lucknow',
  'Central University of Haryana',
  'Ch. Ranbir Singh University, Jind',
  'Chandigarh University, Unnao',
  'Chaudhary Devi Lal University, Sirsa',
  'Chhatrapati Shahu Ji Maharaj University, Kanpur',
  'Dayalbagh Educational Institute, Agra',
  'Deen Dayal Upadhyaya Gorakhpur University',
  'Deenbandhu Chhotu Ram University of Science and Technology, Murthal',
  'Dr. Bhimrao Ambedkar University, Agra',
  'Guru Jambheshwar University of Science and Technology, Hisar',
  'Indian Agricultural Research Institute',
  'Indira Gandhi University, Meerpur, Rewari',
  'Jamia Millia Islamia',
  'K.R. Mangalam University',
  'Kurukshetra University',
  'Maharishi Markandeshwar (Deemed to be University), Mullana, Ambala',
  'Manav Rachna International University (Deemed to be University), Faridabad',
  'NIILM University, Kaithal',
  'Om Sterling Global University, Hisar',
  'Sharda University',
  'Shree Guru Gobind Singh Tricentenary University',
  'Swami Vivekanand Subharti University',
  'University of Delhi',
  'Vidya University, Meerut',
] as const;

export interface UniversityMeta {
  website?: string;
  logo?: string;
}

export const UNIVERSITY_META: Record<string, UniversityMeta> = {
  'Aligarh Muslim University': {
    website: 'https://www.amu.ac.in',
    logo: '/images/universities/amu-v2.png',
  },
  'Amity University Uttar Pradesh': {
    website: 'https://www.amity.edu',
    logo: '/images/universities/amity-up.png',
  },
  'Apeejay Stya University, Gurugram': {
    website: 'https://university.apeejay.edu',
    logo: '/images/universities/apeejay-stya.png',
  },
  'Banaras Hindu University': {
    website: 'https://www.bhu.ac.in',
    logo: '/images/universities/bhu.jpg',
  },
  'Bhagat Phool Singh Mahila Vishwavidyalaya, Sonipat': {
    // bpsmv.ac.in currently lacks a valid HTTPS certificate (HTTP only).
    logo: '/images/universities/bpsmv.png',
  },
  'Bhatkhande Music Institute, Lucknow': {
    website: 'https://www.bhatkhandeuniversity.ac.in',
    logo: '/images/universities/bhatkhande.png',
  },
  'Central University of Haryana': {
    website: 'https://www.cuh.ac.in',
    logo: '/images/universities/cuh.png',
  },
  'Ch. Ranbir Singh University, Jind': {
    website: 'https://crsu.ac.in',
    logo: '/images/universities/crsu.png',
  },
  'Chandigarh University, Unnao': {
    website: 'https://www.culko.in',
    logo: '/images/universities/cu-unnao.png',
  },
  'Chaudhary Devi Lal University, Sirsa': {
    website: 'https://www.cdlu.ac.in',
    logo: '/images/universities/cdlu.png',
  },
  'Chhatrapati Shahu Ji Maharaj University, Kanpur': {
    website: 'https://csjmu.ac.in',
    logo: '/images/universities/csjmu.png',
  },
  'Dayalbagh Educational Institute, Agra': {
    website: 'https://www.dei.ac.in',
    logo: '/images/universities/dei-v2.jpg',
  },
  'Deen Dayal Upadhyaya Gorakhpur University': {
    website: 'https://ddugu.ac.in',
    logo: '/images/universities/ddugu.png',
  },
  'Deenbandhu Chhotu Ram University of Science and Technology, Murthal': {
    website: 'https://www.dcrustm.ac.in',
    logo: '/images/universities/dcrust.jpg',
  },
  'Dr. Bhimrao Ambedkar University, Agra': {
    website: 'https://dbrau.ac.in',
    logo: '/images/universities/dbrau.png',
  },
  'Guru Jambheshwar University of Science and Technology, Hisar': {
    website: 'https://www.gjust.ac.in',
    logo: '/images/universities/gjust.png',
  },
  'Indian Agricultural Research Institute': {
    website: 'https://www.iari.res.in',
    logo: '/images/universities/iari.png',
  },
  'Indira Gandhi University, Meerpur, Rewari': {
    website: 'https://igu.ac.in',
    logo: '/images/universities/igu.png',
  },
  'Jamia Millia Islamia': {
    website: 'https://www.jmi.ac.in',
    logo: '/images/universities/jmi-v2.png',
  },
  'K.R. Mangalam University': {
    website: 'https://www.krmangalam.edu.in',
    logo: '/images/universities/krmangalam.png',
  },
  'Kurukshetra University': {
    website: 'https://www.kuk.ac.in',
    logo: '/images/universities/kuk.png',
  },
  'Maharishi Markandeshwar (Deemed to be University), Mullana, Ambala': {
    website: 'https://www.mmumullana.org',
    logo: '/images/universities/mmdu.jpg',
  },
  'Manav Rachna International University (Deemed to be University), Faridabad': {
    website: 'https://manavrachna.edu.in',
    logo: '/images/universities/mriirs.png',
  },
  'NIILM University, Kaithal': {
    website: 'https://www.niilmuniversity.ac.in',
    logo: '/images/universities/niilm.png',
  },
  'Om Sterling Global University, Hisar': {
    website: 'https://osgu.ac.in',
    logo: '/images/universities/osgu.png',
  },
  'Sharda University': {
    website: 'https://www.sharda.ac.in',
    logo: '/images/universities/sharda.png',
  },
  'Shree Guru Gobind Singh Tricentenary University': {
    website: 'https://sgtuniversity.ac.in',
    logo: '/images/universities/sgt.jpg',
  },
  'Swami Vivekanand Subharti University': {
    website: 'https://subharti.org',
    logo: '/images/universities/subharti.png',
  },
  'University of Delhi': {
    website: 'https://www.du.ac.in',
    logo: '/images/universities/du.jpg',
  },
  'Vidya University, Meerut': {
    website: 'https://vidya.edu.in',
    logo: '/images/universities/vidya.png',
  },
};
