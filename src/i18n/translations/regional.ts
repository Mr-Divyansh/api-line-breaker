import type { PartialTranslationDict } from '../en';

/**
 * Curated partial core-UI translations for additional Indian regional languages.
 * Languages without sufficiently verified UI strings stay as empty objects so
 * they honestly display "English fallback" rather than fabricated translations.
 */
export const regionalTranslations: Record<string, PartialTranslationDict> = {
  // Bhojpuri (भोजपुरी)
  bho: {
    'nav.home': 'होम',
    'nav.findPlace': 'जगह खोजीं',
    'nav.trackToken': 'टोकन ट्रैक करीं',
    'nav.about': 'परिचय',
    'nav.developer': 'डेवलपर',
    'nav.emergency': 'आपातकाल',
    'nav.login': 'लॉगिन',
    'nav.patientPortal': 'मरीज़ पोर्टल',
    'nav.staffPortal': 'स्टाफ़ पोर्टल',
    'common.close': 'बंद करीं',
    'common.cancel': 'रद्द करीं',
    'common.search': 'खोजीं',
    'common.loading': 'लोड हो रहल बा…',
    'lang.buttonText': 'भाषा',
    'lang.modalTitle': 'भाषा चुनीं',
    'lang.searchPlaceholder': 'अंग्रेज़ी भा मूल नाम से खोजीं…',
    'home.badge': 'स्मार्ट अस्पताल लाइन प्रबंधन',
    'home.getToken': 'टोकन लीं',
    'home.findPlace': 'जगह खोजीं',
    'home.emergencyTitle': 'आपातकालीन मदद',
    'home.emergencyDesc': 'तुरंत मदद खातिर 112 प फोन करीं।',
    'home.call112': '112 प फोन करीं',
  },

  // Rajasthani (राजस्थानी)
  raj: {
    'nav.home': 'घर',
    'nav.findPlace': 'जगह ढूंढो',
    'nav.trackToken': 'टोकन ट्रैक करो',
    'nav.about': 'परिचय',
    'nav.developer': 'डेवलपर',
    'nav.emergency': 'आपातकाल',
    'nav.login': 'लॉगिन',
    'common.close': 'बंद करो',
    'common.cancel': 'रद्द करो',
    'common.search': 'ढूंढो',
    'lang.buttonText': 'भासा',
    'lang.modalTitle': 'भासा चुणो',
    'home.getToken': 'टोकन लो',
    'home.findPlace': 'जगह ढूंढो',
    'home.emergencyTitle': 'आपातकालीन मदद',
    'home.call112': '112 पर कॉल करो',
  },

  // Chhattisgarhi (छत्तीसगढ़ी)
  hne: {
    'nav.home': 'होम',
    'nav.findPlace': 'जगह खोजव',
    'nav.trackToken': 'टोकन देखव',
    'nav.about': 'परिचय',
    'nav.developer': 'डेवलपर',
    'nav.emergency': 'आपातकाल',
    'nav.login': 'लॉगिन',
    'common.close': 'बंद करव',
    'common.cancel': 'रद्द करव',
    'common.search': 'खोजव',
    'lang.buttonText': 'भासा',
    'lang.modalTitle': 'भासा चुनव',
    'home.getToken': 'टोकन लेवव',
    'home.findPlace': 'जगह खोजव',
    'home.emergencyTitle': 'आपातकालीन मदद',
    'home.call112': '112 म कॉल करव',
  },

  // Haryanvi (हरियाणवी)
  bgc: {
    'nav.home': 'होम',
    'nav.findPlace': 'जगह टोहो',
    'nav.trackToken': 'टोकन देखो',
    'nav.about': 'बारे मैं',
    'nav.emergency': 'आपातकाल',
    'nav.login': 'लॉगिन',
    'common.close': 'बंद करो',
    'common.cancel': 'रद्द करो',
    'common.search': 'ढूंढो',
    'lang.buttonText': 'बोली',
    'lang.modalTitle': 'भासा चुनो',
    'home.getToken': 'टोकन लो',
    'home.emergencyTitle': 'आपातकालीन मदद',
    'home.call112': '112 पै कॉल करो',
  },

  // Garhwali (गढ़वाली)
  gbm: {
    'nav.home': 'होम',
    'nav.findPlace': 'जगह खोजा',
    'nav.trackToken': 'टोकन देखा',
    'nav.about': 'परिचय',
    'nav.emergency': 'आपातकाल',
    'nav.login': 'लॉगिन',
    'common.close': 'बंद करा',
    'common.search': 'खोजा',
    'lang.buttonText': 'भाषा',
    'lang.modalTitle': 'भाषा चुना',
    'home.getToken': 'टोकन ल्या',
  },

  // Kumaoni (कुमाऊँनी)
  kfy: {
    'nav.home': 'होम',
    'nav.findPlace': 'जगह खोजो',
    'nav.trackToken': 'टोकन देखो',
    'nav.about': 'परिचय',
    'nav.emergency': 'आपातकाल',
    'nav.login': 'लॉगिन',
    'common.close': 'बंद करो',
    'common.search': 'खोजो',
    'lang.buttonText': 'भाषा',
    'lang.modalTitle': 'भाषा चुनो',
    'home.getToken': 'टोकन लियो',
  },

  // Himachali Pahari (हिमाचली पहाड़ी)
  him: {
    'nav.home': 'घर',
    'nav.findPlace': 'जगह टोप्पो',
    'nav.trackToken': 'टोकन दिक्खो',
    'nav.about': 'बारे च',
    'nav.emergency': 'आपातकाल',
    'nav.login': 'लॉगिन',
    'common.close': 'बंद करा',
    'common.search': 'टोप्पो',
    'lang.buttonText': 'बोली',
    'lang.modalTitle': 'भाषा चुणा',
    'home.getToken': 'टोकन ल्या',
  },

  // Khasi (Ka Ktien Khasi)
  kha: {
    'nav.home': 'Shiliang',
    'nav.findPlace': 'Wad Jaka',
    'nav.trackToken': 'Bud ia u Token',
    'nav.emergency': 'Kyrkieh',
    'nav.login': 'Rung',
    'common.close': 'Khang',
    'common.search': 'Wad',
    'lang.buttonText': 'Ktien',
    'lang.modalTitle': 'Jied Ktien',
  },

  // Mizo (Mizo ṭawng)
  lus: {
    'nav.home': 'In',
    'nav.findPlace': 'Hmun Zawnna',
    'nav.trackToken': 'Token Chhuina',
    'nav.about': 'Chanchin',
    'nav.emergency': 'Chhiatrupna',
    'nav.login': 'Luhna',
    'common.close': 'Khar rawh',
    'common.cancel': 'Sut leh',
    'common.search': 'Zawng rawh',
    'lang.buttonText': 'Ṭawng',
    'lang.modalTitle': 'Ṭawng Thlang rawh',
    'home.getToken': 'Token La rawh',
    'home.call112': '112 Call rawh',
  },

  // Kokborok (ককবরক)
  trp: {
    'nav.home': 'নক',
    'nav.findPlace': 'জায়গা নাইদি',
    'nav.emergency': 'জরুরি',
    'nav.login': 'লগইন',
    'common.close': 'বন্ধ খাইদি',
    'lang.buttonText': 'কক',
  },

  // Tulu (ತುಳು)
  tcy: {
    'nav.home': 'ಇಲ್ಲ್',
    'nav.findPlace': 'ಜಾಗೆ ನಾಡ್ಲೆ',
    'nav.trackToken': 'ಟೋಕನ್ ತೂಲೆ',
    'nav.emergency': 'ತುರ್ತು',
    'nav.login': 'ಲಾಗಿನ್',
    'common.close': 'ಮುಚ್ಚುಲೆ',
    'common.search': 'ನಾಡ್ಲೆ',
    'lang.buttonText': 'ಭಾಸೆ',
    'lang.modalTitle': 'ಭಾಸೆ ಆರಿಸಾಲೆ',
    'home.getToken': 'ಟೋಕನ್ ದೆತೊನ್ಲೆ',
  },

  // Sambalpuri (ସମ୍ବଲପୁରୀ)
  spv: {
    'nav.home': 'ଘର୍',
    'nav.findPlace': 'ଜାଗା ଖୋଜୁନ୍',
    'nav.trackToken': 'ଟୋକେନ୍ ଦେଖୁନ୍',
    'nav.emergency': 'ଜରୁରୀ',
    'nav.login': 'ଲଗଇନ୍',
    'common.close': 'ବନ୍ଦ୍ କରୁନ୍',
    'common.search': 'ଖୋଜୁନ୍',
    'lang.buttonText': 'ଭାଷା',
    'lang.modalTitle': 'ଭାଷା ବାଛୁନ୍',
    'home.getToken': 'ଟୋକେନ୍ ନିଅନ୍',
  },

  // Magahi (मगही)
  mag: {
    'nav.home': 'होम',
    'nav.findPlace': 'जगह खोजू',
    'nav.trackToken': 'टोकन देखू',
    'nav.emergency': 'आपातकाल',
    'nav.login': 'लॉगिन',
    'common.close': 'बंद करू',
    'common.search': 'खोजू',
    'lang.buttonText': 'भाषा',
    'lang.modalTitle': 'भाषा चुनू',
    'home.getToken': 'टोकन लू',
  },

  // Angika (अंगिका)
  anp: {
    'nav.home': 'होम',
    'nav.findPlace': 'जगह खोजू',
    'nav.emergency': 'आपातकाल',
    'nav.login': 'लॉगिन',
    'common.close': 'बंद करू',
    'lang.buttonText': 'भाषा',
    'lang.modalTitle': 'भाषा चुनू',
  },

  // Braj (ब्रजभाषा)
  bra: {
    'nav.home': 'होम',
    'nav.findPlace': 'जगह ढूँढौ',
    'nav.emergency': 'आपातकाल',
    'nav.login': 'लॉगिन',
    'common.close': 'बंद करौ',
    'lang.buttonText': 'भाषा',
    'lang.modalTitle': 'भाषा चुनौ',
  },

  // Bundeli (बुन्देली)
  bns: {
    'nav.home': 'होम',
    'nav.findPlace': 'जगह ढूँढो',
    'nav.emergency': 'आपातकाल',
    'nav.login': 'लॉगिन',
    'common.close': 'बंद करो',
    'lang.buttonText': 'बोली',
    'lang.modalTitle': 'भाषा चुनो',
  },

  // Nagpuri (नागपुरी)
  sck: {
    'nav.home': 'होम',
    'nav.findPlace': 'जगह खोजू',
    'nav.emergency': 'आपातकाल',
    'nav.login': 'लॉगिन',
    'common.close': 'बंद करू',
    'lang.buttonText': 'भाषा',
    'lang.modalTitle': 'भाषा चुनू',
  },

  // Honestly marked English fallback (registry-ready for community translations)
  gon: {},
  kru: {},
  unr: {},
  hoc: {},
};
