import { jarirFarewellGlosses } from './verse-glossary-jarir-ban-al-khalit';
import { ibnKhafajaLongingGlosses } from './verse-glossary-ibn-khafaja-ajabtu-wa-qad-nada';
import { ibnNubataLoveGlosses } from './verse-glossary-ibn-nubata-ajabtu-munadi';
import { hafizLanguageGlosses } from './verse-glossary-hafiz-ibrahim-s2-126-160';
import { shawqiTeacherGlosses } from './verse-glossary-shawqi-qum-lil-muallim';
import { ibnAlFaridGlosses } from './verse-glossary-ibn-al-farid-qalbi-yuhaddithuni';
import { bashsharGlosses } from './verse-glossary-bashshar-daaka-al-hubb';
import { shafiiQasaGlosses } from './verse-glossary-shafii-walamma-qasa-qalbi';
import { lamiyyaGlosses } from './verse-glossary-shanfara-lamiyyat-al-arab';
import { abuNuwasGlosses } from './verse-glossary-abu-nuwas-da-anka-lawmi';
import { abuAlAtahiyahGlosses } from './verse-glossary-abu-al-atahiya-s2-23-437';
import { hatimGlosses } from './verse-glossary-hatim-amawi-qad-tala';
import { kabFullGlosses } from './verse-glossary-kab-banat-suad';
import { maarriElegyGlosses } from './verse-glossary-maarri-ghayr-mujdin';
import { khansaElegyGlosses } from './verse-glossary-al-khansa-s2-16-26';
import { ibnAlRumiElegyGlosses } from './verse-glossary-ibn-al-rumi-bukaoukuma';
import { buhturiExcerptGlosses } from './verse-glossary-buhturi-suntu-nafsi';
import { ibnZaydunExcerptGlosses } from './verse-glossary-ibn-zaydun-nuniyya';
import { shabbiExcerptGlosses } from './verse-glossary-shabbi-iradat-al-hayat';
import { classicExcerptGlosses } from './verse-glossary-classics';
import { mutanabbiSecondGlosses } from './verse-glossary-mutanabbi-second';
import { alAshaFullGlosses } from './verse-glossary-al-asha-full';
import { harithFullGlosses } from './verse-glossary-harith-full';
import { amrBinKulthumFullGlosses } from './verse-glossary-amr-bin-kulthum-full';
import { abidFullGlosses } from './verse-glossary-abid-full';
import { nabighaFullGlosses } from './verse-glossary-nabigha-full';
import { antaraFullGlosses } from './verse-glossary-antara-full';
import { labidFullGlosses } from './verse-glossary-labid-full';
import { glossKey, type GlossedVerse, type VerseGloss } from './verse-gloss-segments';
import { imruFullGlosses } from './verse-glossary-imru';
import { muallaqatGlosses } from './verse-glossary-muallaqat';
import { mutanabbiGlosses } from './verse-glossary-mutanabbi';
import { recurringGlosses } from './verse-glossary-recurring';
import { tarafaFullGlosses } from './verse-glossary-tarafa-full';
import { zuhayrFullGlosses } from './verse-glossary-zuhayr-full';

// Original contextual notes, with references to the relevant dictionary entries.
// Bind each note to both hemistichs, not a position or a potentially ambiguous word.
const antara: GlossedVerse[] = [
  {
    sadr: 'حَكِّم سُيوفَكَ في رِقابِ العُذَّلِ',
    ajuz: 'وَإِذا نَزَلتَ بِدارِ ذُلٍّ فَاِرحَلِ',
    glosses: [
      {
        half: 'sadr',
        surface: 'العذل',
        headword: 'العُذَّل',
        meaning: 'الذين يلومون الشاعر ويعيبون عليه ما يفعل.',
        source: {
          label: 'لسان العرب، مادة عذل',
          href: 'https://www.islamweb.net/ar/library/content/122/5369/عذل',
        },
      },
    ],
  },
  {
    sadr: 'وَإِذا الجَبانُ نَهاكَ يَومَ كَريهَةٍ',
    ajuz: 'خَوفاً عَلَيكَ مِنَ اِزدِحامِ الجَحفَلِ',
    glosses: [
      {
        half: 'sadr',
        surface: 'يوم كريهة',
        headword: 'يَوْم كَرِيهَة',
        meaning: 'يوم قتال شديد.',
        source: {
          label: 'لسان العرب، مادة كره',
          href: 'https://www.islamweb.net/ar/library/content/122/7131/كره',
        },
      },
      {
        half: 'ajuz',
        surface: 'الجحفل',
        headword: 'الجَحْفَل',
        meaning: 'الجيش الكبير الذي يضمّ فرسانًا.',
        source: {
          label: 'لسان العرب، مادة جحفل',
          href: 'https://ablibrary.net/book_content/b/3499/102',
        },
      },
    ],
  },
  {
    sadr: 'وَاِختَر لِنَفسِكَ مَنزِلاً تَعلو بِهِ',
    ajuz: 'أَو مُت كَريماً تَحتَ ظُلِّ القَسطَلِ',
    glosses: [
      {
        half: 'ajuz',
        surface: 'القسطل',
        headword: 'القَسْطَل',
        meaning: 'الغبار الكثيف الذي يعلو ساحة القتال.',
        source: {
          label: 'لسان العرب، مادة قسطل',
          href: 'https://ablibrary.net/book_content/b/3499/557',
        },
      },
    ],
  },
  {
    sadr: 'فَالمَوتُ لا يُنجيكَ مِن آفاتِهِ',
    ajuz: 'حِصنٌ وَلَو شَيَّدتَهُ بِالجَندَلِ',
    glosses: [
      {
        half: 'ajuz',
        surface: 'بالجندل',
        headword: 'الجَنْدَل',
        meaning: 'الحجارة؛ أي ولو بَنَيْتَ الحصنَ من حجر.',
        source: {
          label: 'لسان العرب، مادة جندل',
          href: 'https://ablibrary.net/book_content/b/3499/128?lang=ar',
        },
      },
    ],
  },
  {
    sadr: 'إِن كُنتَ في عَدَدِ العَبيدِ فَهِمَّتي',
    ajuz: 'فَوقَ الثُرَيّا وَالسِماكِ الأَعزَلِ',
    glosses: [
      {
        half: 'ajuz',
        surface: 'والسماك الأعزل',
        headword: 'السِّمَاك الأَعْزَل',
        meaning: 'اسم نجم لامع. يذكره الشاعر مع الثريّا ليصوّر علوّ همّته.',
        source: {
          label: 'لسان العرب، مادة سمك',
          href: 'https://almntqim.com/٣٩٤٥_لسان-العرب-ابن-منظور-ج-١٠/٤٤٤_الصفحة/فصل-السين-المهملة',
        },
      },
    ],
  },
  {
    sadr: 'وَبِذابِلي وَمُهَنَّدي نِلتُ العُلا',
    ajuz: 'لا بِالقَرابَةِ وَالعَديدِ الأَجزَلِ',
    glosses: [
      {
        half: 'sadr',
        surface: 'وبذابلي',
        headword: 'الذَّابِل',
        meaning: 'رمحي الدقيق. الواو للعطف والباء تدلّ على ما استعان به الشاعر.',
        source: {
          label: 'لسان العرب، مادة ذبل',
          href: 'https://www.islamweb.net/ar/library/content/122/2884/ذبل',
        },
      },
    ],
  },
  {
    sadr: 'وَرَمَيتُ مُهري في العَجاجِ فَخاضَهُ',
    ajuz: 'وَالنارُ تَقدَحُ مِن شِفارِ الأَنصُلِ',
    glosses: [
      {
        half: 'sadr',
        surface: 'العجاج',
        headword: 'العَجَاج',
        meaning: 'الغبار الذي تثيره الحركة، وهنا غبار الخيل في القتال.',
        source: {
          label: 'لسان العرب، مادة عجج',
          href: 'https://www.islamweb.net/ar/library/content/122/5319/عجج',
        },
      },
    ],
  },
  {
    sadr: 'خاضَ العَجاجَ مُحَجَّلاً حَتّى إِذا',
    ajuz: 'شَهِدَ الوَقيعَةَ عادَ غَيرَ مُحَجَّلِ',
    glosses: [
      {
        half: 'sadr',
        surface: 'محجلا',
        headword: 'مُحَجَّل',
        meaning: 'فرس في أسفل بعض قوائمه بياض مميّز.',
        source: {
          label: 'لسان العرب، مادة حجل',
          href: 'https://www.islamweb.net/ar/library/content/122/1632/حجل',
        },
      },
    ],
  },
  {
    sadr: 'وَالثَغرُ مِن تَحتِ اللِثامِ كَأَنَّهُ',
    ajuz: 'بَرقٌ تَلَألَأَ في الظَلامِ المُسدَلِ',
    glosses: [
      {
        half: 'sadr',
        surface: 'اللثام',
        headword: 'اللِّثَام',
        meaning: 'غطاءٌ يستر الفم وما حوله من أسفل الوجه.',
        source: {
          label: 'لسان العرب، مادة لثم',
          href: 'https://ablibrary.net/book_content/b/3500/533?lang=ar',
        },
      },
    ],
  },
  {
    sadr: 'لا تَسقِني ماءَ الحَياةِ بِذِلَّةٍ',
    ajuz: 'بَل فَاِسقِني بِالعِزِّ كَأسَ الحَنظَلِ',
    glosses: [
      {
        half: 'ajuz',
        surface: 'الحنظل',
        headword: 'الحَنْظَل',
        meaning: 'نباتٌ ثمره شديد المرارة؛ وهنا صورةٌ للحياة المرّة مع العزّة.',
        source: {
          label: 'لسان العرب، مادة حنظل',
          href: 'https://www.islamweb.org/ar/library/index.php?ID=1961&bk_no=122&flag=1&page=bookcontents',
        },
      },
    ],
  },
];

const imruAlQays: GlossedVerse[] = [
  {
    sadr: 'قِفا نَبْكِ مِنْ ذِكْرى حَبيبٍ وَمَنْزِلِ',
    ajuz: 'بِسِقْطِ اللِّوى بَيْنَ الدَّخولِ فَحَوْمَلِ',
    glosses: [
      {
        half: 'sadr',
        surface: 'قفا',
        headword: 'قِفا',
        meaning: 'توقّفا؛ يخاطب الشاعر رفيقين ويطلب منهما أن يقفا معه.',
        source: {
          label: 'الزوزني، شرح المعلّقات السبع',
          href: 'https://islamport.com/l/adb/5474/47.htm',
        },
      },
      {
        half: 'ajuz',
        surface: 'بسقط اللوى',
        headword: 'سِقْط اللِّوَى',
        meaning: 'عند طرف الرمل المنعطف؛ الموضع الذي يذكر فيه الشاعر منزل الأحبة.',
        source: {
          label: 'الزوزني، شرح المعلّقات السبع',
          href: 'https://islamport.com/l/adb/5474/47.htm',
        },
      },
    ],
  },
  {
    sadr: 'فَتوضِحَ فَالمِقْراةِ لَمْ يَعْفُ رَسْمُها',
    ajuz: 'لِما نَسَجَتْها مِنْ جَنوبٍ وَشَمْأَلِ',
    glosses: [
      {
        half: 'sadr',
        surface: 'لم يعف رسمها',
        headword: 'لَمْ يَعْفُ رَسْمُها',
        meaning: 'لم تختفِ آثار الديار على الرغم من مرور الرياح عليها.',
        source: {
          label: 'الزوزني، شرح المعلّقات السبع',
          href: 'https://islamport.com/l/adb/5474/47.htm',
        },
      },
      {
        half: 'ajuz',
        surface: 'جنوب وشمأل',
        headword: 'جَنُوب وَشَمْأَل',
        meaning: 'ريح الجنوب وريح الشمال؛ تغطّي إحداهما الآثار وتكشفها الأخرى.',
        source: {
          label: 'الزوزني، شرح المعلّقات السبع',
          href: 'https://islamport.com/l/adb/5474/47.htm',
        },
      },
    ],
  },
  {
    sadr: 'تَرى بَعَرَ الآرامِ في عَرَصاتِها',
    ajuz: 'وَقيعانِها كَأَنَّهُ حَبُّ فُلْفُلِ',
    glosses: [
      {
        half: 'sadr',
        surface: 'الآرام',
        headword: 'الآرام',
        meaning: 'ظباء بيضاء، واحدها رِئْم. يرصد الشاعر آثارها في الديار المهجورة.',
        source: {
          label: 'الزوزني، شرح المعلّقات السبع',
          href: 'https://islamport.com/l/adb/5474/47.htm',
        },
      },
      {
        half: 'sadr',
        surface: 'عرصاتها',
        headword: 'عَرَصَاتُها',
        meaning: 'ساحات الديار المكشوفة، التي لا بناء فيها.',
        source: {
          label: 'الزوزني، شرح المعلّقات السبع',
          href: 'https://islamport.com/l/adb/5474/47.htm',
        },
      },
      {
        half: 'ajuz',
        surface: 'وقيعانها',
        headword: 'القِيعَان',
        meaning: 'الأراضي المستوية المكشوفة من تلك الديار.',
        source: {
          label: 'الزوزني، شرح المعلّقات السبع',
          href: 'https://islamport.com/l/adb/5474/48.htm',
        },
      },
    ],
  },
  {
    sadr: 'كَأَنّي غَداةَ البَيْنِ يَوْمَ تَحَمَّلوا',
    ajuz: 'لَدى سَمُراتِ الحَيِّ ناقِفُ حَنْظَلِ',
    glosses: [
      {
        half: 'sadr',
        surface: 'غداة البين',
        headword: 'غَدَاة البَيْن',
        meaning: 'صباح الفراق، حين رحل أهل الحبيبة.',
        source: {
          label: 'شرح المعلّقات السبع، شرح البيت الرابع في الطبعة',
          href: 'https://islamport.com/l/adb/5474/48.htm',
        },
      },
      {
        half: 'ajuz',
        surface: 'ناقف حنظل',
        headword: 'نَاقِف حَنْظَل',
        meaning: 'من يشقّ ثمرة الحنظل المرّة ليُخرج بذورها.',
        source: {
          label: 'شرح المعلّقات السبع، شرح البيت الرابع في الطبعة',
          href: 'https://islamport.com/l/adb/5474/48.htm',
        },
      },
    ],
  },
  {
    sadr: 'وُقوفًا بِها صَحْبي عَلَيَّ مَطِيَّهُمْ',
    ajuz: 'يَقولونَ لا تَهْلِكْ أَسًى وَتَجَمَّلِ',
    glosses: [
      {
        half: 'sadr',
        surface: 'مطيهم',
        headword: 'المَطِيّ',
        meaning: 'رواحلهم التي كانوا يركبونها، والمقصود الإبل.',
        source: {
          label: 'الزوزني، شرح المعلّقات السبع',
          href: 'https://islamport.com/l/adb/5474/48.htm',
        },
      },
      {
        half: 'ajuz',
        surface: 'أسى',
        headword: 'أَسًى',
        meaning: 'حزن شديد على الفراق.',
        source: {
          label: 'الزوزني، شرح المعلّقات السبع',
          href: 'https://islamport.com/l/adb/5474/49.htm',
        },
      },
    ],
  },
  {
    sadr: 'وَإِنَّ شِفائي عَبْرَةٌ مُهَراقَةٌ',
    ajuz: 'فَهَلْ عِنْدَ رَسْمٍ دارِسٍ مِنْ مُعَوَّلِ',
    glosses: [
      {
        half: 'sadr',
        surface: 'عبرة مهراقة',
        headword: 'عَبْرَة مُهَرَاقَة',
        meaning: 'دمعة تُسكَب؛ يرى الشاعر أن البكاء يخفّف ما به.',
        source: {
          label: 'الزوزني، شرح المعلّقات السبع',
          href: 'https://islamport.com/l/adb/5474/49.htm',
        },
      },
      {
        half: 'ajuz',
        surface: 'رسم دارس',
        headword: 'رَسْم دَارِس',
        meaning: 'أثر منزل قديم طمسته الأيام حتى كاد يزول.',
        source: {
          label: 'الزوزني، شرح المعلّقات السبع',
          href: 'https://islamport.com/l/adb/5474/49.htm',
        },
      },
      {
        half: 'ajuz',
        surface: 'معول',
        headword: 'مُعَوَّل',
        meaning: 'ما يُعتمَد عليه أو يُلجَأ إليه. ويذكر الشرح أيضًا وجهًا يتصل بالبكاء.',
        source: {
          label: 'الزوزني، شرح المعلّقات السبع',
          href: 'https://islamport.com/l/adb/5474/49.htm',
        },
      },
    ],
  },
  {
    sadr: 'فَفاضَت دُموعُ العَينِ مِنّي صَبابَةً',
    ajuz: 'عَلى النَحرِ حَتّى بَلَّ دَمعِيَ مِحمَلي',
    glosses: [
      {
        half: 'sadr',
        surface: 'صبابة',
        headword: 'صَبَابَة',
        meaning: 'رقّة الشوق وشدّته إلى من يحبّ.',
        source: {
          label: 'الزوزني، شرح المعلّقات السبع',
          href: 'https://islamport.com/l/adb/5474/50.htm',
        },
      },
      {
        half: 'ajuz',
        surface: 'محملي',
        headword: 'مِحْمَلِي',
        meaning: 'حِمالة سيفي؛ بلغ دمعه هذه الحِمالة.',
        source: {
          label: 'الزوزني، شرح المعلّقات السبع',
          href: 'https://islamport.com/l/adb/5474/50.htm',
        },
      },
    ],
  },
  {
    sadr: 'ويوم عقرتُ للعذارى مطيتي',
    ajuz: 'فيا عَجَباً من كورِها المُتَحَمَّلِ',
    glosses: [
      {
        half: 'sadr',
        surface: 'مطيتي',
        headword: 'مَطِيَّتِي',
        meaning: 'ناقتي التي أركبها.',
        source: {
          label: 'الزوزني، شرح المعلّقات السبع',
          href: 'https://islamport.com/l/adb/5474/51.htm',
        },
      },
      {
        half: 'ajuz',
        surface: 'كورِها',
        headword: 'كَوْرُها',
        meaning: 'رَحل الناقة مع أدواته، أي ما يوضع عليها للركوب.',
        source: {
          label: 'الزوزني، شرح المعلّقات السبع',
          href: 'https://islamport.com/l/adb/5474/51.htm',
        },
      },
    ],
  },
  {
    sadr: 'فظلَّ العذارى يرتمينَ بلحمها',
    ajuz: 'وشحمٍ كهداب الدمقس المفتل',
    glosses: [
      {
        half: 'ajuz',
        surface: 'كهداب الدمقس',
        headword: 'هُدَّاب الدِّمَقْس',
        meaning: 'مثل خيوط أطراف الحرير؛ يشبّه بها شحم الناقة.',
        source: {
          label: 'الزوزني، شرح المعلّقات السبع',
          href: 'https://islamport.com/l/adb/5474/52.htm',
        },
      },
    ],
  },
];

function contextKey(sadr: string, ajuz: string) {
  return JSON.stringify([sadr, ajuz].map((half) => glossKey(half).trim().replace(/\s+/gu, ' ')));
}

const poemData: [string, GlossedVerse[]][] = [
  ['antara-bin-shaddad-s2-42-113', antara],
  ['imru-al-qays-muallaqa', [...imruAlQays, ...imruFullGlosses]],
  ...muallaqatGlosses,
  ...mutanabbiGlosses,
  ...recurringGlosses,
  ['tarafa-muallaqa', tarafaFullGlosses],
  ['zuhayr-muallaqa', zuhayrFullGlosses],
  ['antara-muallaqa', antaraFullGlosses],
  ['labid-muallaqa', labidFullGlosses],
  ['al-asha-muallaqa', alAshaFullGlosses],
  ['harith-muallaqa', harithFullGlosses],
  ['amr-bin-kulthum-muallaqa', amrBinKulthumFullGlosses],
  ['abid-muallaqa', abidFullGlosses],
  ['nabigha-muallaqa', nabighaFullGlosses],
  ...mutanabbiSecondGlosses,
  ...classicExcerptGlosses,
  ['buhturi-suntu-nafsi', buhturiExcerptGlosses],
  ['ibn-zaydun-nuniyya', ibnZaydunExcerptGlosses],
  ['shabbi-iradat-al-hayat', shabbiExcerptGlosses],
  ['ibn-al-rumi-bukaoukuma', ibnAlRumiElegyGlosses],
  ['al-khansa-s2-16-26', khansaElegyGlosses],
  ['maarri-ghayr-mujdin', maarriElegyGlosses],
  ['hatim-amawi-qad-tala', hatimGlosses],
  ['kab-banat-suad', kabFullGlosses],
  ['shanfara-lamiyyat-al-arab', lamiyyaGlosses],
  ['abu-nuwas-da-anka-lawmi', abuNuwasGlosses],
  ['abu-al-atahiya-s2-23-437', abuAlAtahiyahGlosses],
  ['ibn-al-farid-qalbi-yuhaddithuni', ibnAlFaridGlosses],
  ['bashshar-daaka-al-hubb', bashsharGlosses],
  ['shafii-walamma-qasa-qalbi', shafiiQasaGlosses],
  ['hafiz-ibrahim-s2-126-160', hafizLanguageGlosses],
  ['shawqi-qum-lil-muallim', shawqiTeacherGlosses],
  ['jarir-ban-al-khalit', jarirFarewellGlosses],
  ['ibn-khafaja-ajabtu-wa-qad-nada', ibnKhafajaLongingGlosses],
  ['ibn-nubata-ajabtu-munadi', ibnNubataLoveGlosses],
];

const byPoem = new Map<string, Map<string, VerseGloss[]>>();
for (const [slug, verses] of poemData) {
  const contexts = byPoem.get(slug) ?? new Map<string, VerseGloss[]>();
  for (const { sadr, ajuz, glosses } of verses) {
    const key = contextKey(sadr, ajuz);
    const current = contexts.get(key) ?? [];
    const combined = new Map(
      current.map((gloss) => [JSON.stringify([gloss.half, glossKey(gloss.surface)]), gloss]),
    );
    for (const gloss of glosses) {
      combined.set(JSON.stringify([gloss.half, glossKey(gloss.surface)]), gloss);
    }
    contexts.set(key, [...combined.values()]);
  }
  byPoem.set(slug, contexts);
}

export function getVerseGlosses(slug: string, sadr: string, ajuz: string | null) {
  if (!ajuz) return undefined;
  return byPoem.get(slug)?.get(contextKey(sadr, ajuz));
}
