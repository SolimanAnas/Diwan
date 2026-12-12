import type { GlossedVerse } from './verse-gloss-segments';

// Editorial selections from the review queue. See docs/verse-glosses.md.
// Each gloss is anchored to the exact verse and is not reused on other occurrences by default.
export const recurringGlosses: [string, GlossedVerse[]][] = [
  [
    'abid-bin-al-abras-15-34',
    [
      {
        sadr: 'مُقفِراتٍ إِلّا رَماداً غَبِيّاً',
        ajuz: 'وَبَقايا مِن دِمنَةِ الأَطلالِ',
        glosses: [
          {
            half: 'ajuz',
            surface: 'دِمنَةِ',
            headword: 'دِمْنَة',
            meaning: 'ما بقي من آثار الدار بعد رحيل أهلها.',
            source: {
              label: 'شرح المعلّقات التسع، تحقيق عبد المجيد همّو',
              href: 'https://islamport.com/l/adb/5516/165.htm',
            },
          },
        ],
      },
    ],
  ],
  [
    'abu-duad-al-iyadi-10012-1',
    [
      {
        sadr: 'هَل تَرى مِن ظَعائِنٍ باكِراتٍ',
        ajuz: 'كَالعَدَولِيِّ سَيرُهُنَّ اِنقِحامُ',
        glosses: [
          {
            half: 'sadr',
            surface: 'ظَعائِنٍ',
            headword: 'ظَعَائِن',
            meaning: 'نساء مسافرات في هوادج على الإبل.',
            source: {
              label: 'شرح المعلّقات التسع، تحقيق عبد المجيد همّو',
              href: 'https://islamport.com/l/adb/5516/169.htm',
            },
          },
        ],
      },
    ],
  ],
  [
    'abu-tammam-al-bayn-jarraani',
    [
      {
        sadr: 'البَينُ جَرَّعَني نَقيعَ الحَنظَلِ',
        ajuz: 'وَالبَينُ أَثكَلَني وَإِن لَم أُثكَلِ',
        glosses: [
          {
            half: 'sadr',
            surface: 'الحَنظَلِ',
            headword: 'الحَنْظَل',
            meaning: 'نبات ثمرُه شديد المرارة، يُضرَب به المثل في المرارة.',
            source: {
              label: 'لسان العرب، مادة حنظل',
              href: 'https://www.islamweb.org/ar/library/index.php?ID=1961&bk_no=122&flag=1&page=bookcontents',
            },
          },
        ],
      },
    ],
  ],
  [
    'abu-tammam-s2-9-82',
    [
      {
        sadr: 'إِنَّ المَنازِلَ ساوَرَتها فُرقَةٌ',
        ajuz: 'أَخلَت مِنَ الآرامِ كُلَّ كِناسِ',
        glosses: [
          {
            half: 'ajuz',
            surface: 'الآرامِ',
            headword: 'الآرام',
            meaning: 'الظباء البيضاء؛ تَذكرها القصيدة مع كِناسها، أي موضع استتارها.',
            source: {
              label: 'الزوزني، شرح المعلّقات السبع',
              href: 'https://islamport.com/l/adb/5474/47.htm',
            },
          },
        ],
      },
    ],
  ],
  [
    'al-shammakh-al-dhubyani-101-2',
    [
      {
        sadr: 'وَكادَت غَداةَ البَينِ يَنطِقُ طَرفُها',
        ajuz: 'بِما تَحتَ مَكنونٍ مِنَ الصَدرِ مُشرَجِ',
        glosses: [
          {
            half: 'sadr',
            surface: 'غَداةَ البَينِ',
            headword: 'غَدَاة البَيْن',
            meaning: 'صباح الفراق، حين رحل الأحبّة.',
            source: {
              label: 'شرح المعلّقات السبع، شرح البيت الرابع في الطبعة',
              href: 'https://islamport.com/l/adb/5474/48.htm',
            },
          },
        ],
      },
    ],
  ],
  [
    'amr-bin-kulthum-muallaqa',
    [
      {
        sadr: 'ظَعَائِنَ مِنْ بَنِي جُشَمِ بِنْ بِكْرٍ',
        ajuz: 'خَلَطْنَ بِمِيْسَمٍ حَسَباً وَدِيْنَا',
        glosses: [
          {
            half: 'sadr',
            surface: 'ظَعَائِنَ',
            headword: 'ظَعَائِن',
            meaning: 'نساء مسافرات في هوادج على الإبل.',
            source: {
              label: 'شرح المعلّقات التسع، تحقيق عبد المجيد همّو',
              href: 'https://islamport.com/l/adb/5516/169.htm',
            },
          },
        ],
      },
    ],
  ],
  [
    'asha-shaqatka-min-qatla',
    [
      {
        sadr: 'شَتّانَ ما يَومي عَلى كورِها',
        ajuz: 'وَيَومُ حَيّانَ أَخي جابِرِ',
        glosses: [
          {
            half: 'sadr',
            surface: 'كورِها',
            headword: 'كَوْرُها',
            meaning: 'رَحلُ الناقة وما معه من أداة الركوب.',
            source: {
              label: 'الزوزني، شرح المعلّقات السبع',
              href: 'https://islamport.com/l/adb/5474/51.htm',
            },
          },
        ],
      },
    ],
  ],
  [
    'barudi-kashf-al-ghumma',
    [
      {
        sadr: 'مِن كُلِّ مُنجَرِدٍ يَهوي بِصاحِبِهِ',
        ajuz: 'بَينَ العَجاجِ هوِيَّ الأَجدَلِ اللَّحِمِ',
        glosses: [
          {
            half: 'ajuz',
            surface: 'العَجاجِ',
            headword: 'العَجَاج',
            meaning: 'الغبار المتطاير الذي يملأ الجوّ.',
            source: {
              label: 'لسان العرب، مادة عجج',
              href: 'https://www.islamweb.net/ar/library/content/122/5319/عجج',
            },
          },
        ],
      },
      {
        sadr: 'وَإِن مَرَرتَ عَلى الرَّوحاءِ فَامرِ لَها',
        ajuz: 'أَخلافَ سارِيَةٍ هَتّانَةِ الدِّيَمِ',
        glosses: [
          {
            half: 'ajuz',
            surface: 'سارِيَةٍ',
            headword: 'سَارِيَة',
            meaning: 'سحابة تمطر ليلًا.',
            source: {
              label: 'الزوزني، شرح المعلّقات السبع',
              href: 'https://islamport.com/l/adb/5474/185.htm',
            },
          },
        ],
      },
    ],
  ],
  [
    'burai-ahaba-suhayran-bil-firaq',
    [
      {
        sadr: 'اذا لَم أذب بعد الفَريق صبابة',
        ajuz: 'فمن أَي شيء بعد ذاك أَذوب',
        glosses: [
          {
            half: 'sadr',
            surface: 'صبابة',
            headword: 'صَبَابَة',
            meaning: 'شدّة الشوق ورقّة القلب لمن يحبّ.',
            source: {
              label: 'الزوزني، شرح المعلّقات السبع',
              href: 'https://islamport.com/l/adb/5474/50.htm',
            },
          },
        ],
      },
    ],
  ],
  [
    'dhu-al-rumma-65-14',
    [
      {
        sadr: 'قِفا نُحَيّي العَرَصاتِ الهُمَّدا',
        ajuz: 'وَالنُؤيَ وَالرَميمَ وَالمُستَوقِدا',
        glosses: [
          {
            half: 'sadr',
            surface: 'قِفا',
            headword: 'قِفَا',
            meaning: 'توقّفا؛ يطلب الشاعر من رفيقيه الوقوف عند آثار الديار.',
            source: {
              label: 'الزوزني، شرح المعلّقات السبع',
              href: 'https://islamport.com/l/adb/5474/47.htm',
            },
          },
        ],
      },
    ],
  ],
  [
    'dhu-al-rumma-ma-balu-aynika',
    [
      {
        sadr: 'مِنْ دِمْنَة ٍ نَسَفَتْ عَنْهَا الصَّبَا سُفعاً',
        ajuz: 'كما تُنشَّرُ بعدَ الطِّيَّة ِ الكتُبُ',
        glosses: [
          {
            half: 'sadr',
            surface: 'دِمْنَة',
            headword: 'دِمْنَة',
            meaning: 'ما بقي من آثار الدار بعد رحيل أهلها.',
            source: {
              label: 'شرح المعلّقات التسع، تحقيق عبد المجيد همّو',
              href: 'https://islamport.com/l/adb/5516/165.htm',
            },
          },
        ],
      },
    ],
  ],
  [
    'farazdaq-inna-alladhi-samaka',
    [
      {
        sadr: 'وَلَقَد وَرِثتُ لِآلِ أَوسٍ مَنطِقاً',
        ajuz: 'كَالسُمِّ خالَطَ جانِبَيهِ الحَنظَلُ',
        glosses: [
          {
            half: 'ajuz',
            surface: 'الحَنظَلُ',
            headword: 'الحَنْظَل',
            meaning: 'نبات ثمرُه شديد المرارة، يُضرَب به المثل في المرارة.',
            source: {
              label: 'لسان العرب، مادة حنظل',
              href: 'https://www.islamweb.org/ar/library/index.php?ID=1961&bk_no=122&flag=1&page=bookcontents',
            },
          },
        ],
      },
    ],
  ],
  [
    'hafiz-naaka-al-nuat',
    [
      {
        sadr: 'وَكَم لَكَ شَكوى هَوىً أَو أَسىً',
        ajuz: 'لَها نَفَثاتٌ تُذيبُ الحَجَر',
        glosses: [
          {
            half: 'sadr',
            surface: 'أَسىً',
            headword: 'أَسًى',
            meaning: 'حزن وألم في النفس.',
            source: {
              label: 'الزوزني، شرح المعلّقات السبع',
              href: 'https://islamport.com/l/adb/5474/49.htm',
            },
          },
        ],
      },
    ],
  ],
  [
    'ibn-farid-tih-dalalan',
    [
      {
        sadr: 'يا أخا العّذلِ فيمن الحُسْنُ مثلي',
        ajuz: 'هامَ وجْداً به عَدِمْتُ أخاكا',
        glosses: [
          {
            half: 'sadr',
            surface: 'العّذلِ',
            headword: 'العَذْل',
            meaning: 'اللَّوم؛ وهنا لومُ المحبّ على هواه.',
            source: {
              label: 'لسان العرب، مادة عذل',
              href: 'https://www.islamweb.net/ar/library/content/122/5369/عذل',
            },
          },
        ],
      },
    ],
  ],
  [
    'ibn-hajar-ain-muminan-sabban',
    [
      {
        sadr: 'سَقيمٌ عادَه عيدُ',
        ajuz: 'أَسىً مذ فارَقَ الأَحباب',
        glosses: [
          {
            half: 'ajuz',
            surface: 'أَسىً',
            headword: 'أَسًى',
            meaning: 'حزن وألم في النفس.',
            source: {
              label: 'الزوزني، شرح المعلّقات السبع',
              href: 'https://islamport.com/l/adb/5474/49.htm',
            },
          },
        ],
      },
    ],
  ],
  [
    'ibn-hajar-ya-sadu-law-kuntu',
    [
      {
        sadr: 'وَإِذا بَدا ذابَ الفؤادُ صَبابَةً',
        ajuz: 'وَالشَمسُ ما زالَت تُذيبُ جَليدا',
        glosses: [
          {
            half: 'sadr',
            surface: 'صَبابَةً',
            headword: 'صَبَابَة',
            meaning: 'شدّة الشوق ورقّة القلب لمن يحبّ.',
            source: {
              label: 'الزوزني، شرح المعلّقات السبع',
              href: 'https://islamport.com/l/adb/5474/50.htm',
            },
          },
        ],
      },
    ],
  ],
  [
    'ibn-hamdis-araayta-lana',
    [
      {
        sadr: 'كثرتْ في الحبّ بها عللي',
        ajuz: 'فظهرتُ أسىً وخفيتُ ضنى',
        glosses: [
          {
            half: 'ajuz',
            surface: 'أسىً',
            headword: 'أَسًى',
            meaning: 'حزن وألم في النفس.',
            source: {
              label: 'الزوزني، شرح المعلّقات السبع',
              href: 'https://islamport.com/l/adb/5474/49.htm',
            },
          },
        ],
      },
    ],
  ],
  [
    'ibn-khafaja-bi-dhat-al-makarim',
    [
      {
        sadr: 'وَجَوبُ الفَجاجِ وَخَوضُ الهُياجِ',
        ajuz: 'وَشَقُّ العَجاجِ وَوَطءُ القِمَم',
        glosses: [
          {
            half: 'ajuz',
            surface: 'العَجاجِ',
            headword: 'العَجَاج',
            meaning: 'الغبار المتطاير الذي يملأ الجوّ.',
            source: {
              label: 'لسان العرب، مادة عجج',
              href: 'https://www.islamweb.net/ar/library/content/122/5319/عجج',
            },
          },
        ],
      },
    ],
  ],
  [
    'jarir-a-tashu-alastum-khayr',
    [
      {
        sadr: 'يُكَلِّفُني فُؤادي مِن هَواهُ',
        ajuz: 'ظَعائِنَ يَجتَزِعنَ عَلى رُماحِ',
        glosses: [
          {
            half: 'ajuz',
            surface: 'ظَعائِنَ',
            headword: 'ظَعَائِن',
            meaning: 'نساء مسافرات في هوادج على الإبل.',
            source: {
              label: 'شرح المعلّقات التسع، تحقيق عبد المجيد همّو',
              href: 'https://islamport.com/l/adb/5516/169.htm',
            },
          },
        ],
      },
    ],
  ],
  [
    'kab-banat-suad',
    [
      {
        sadr: 'وَمَا سُعَادُ غَداةَ البَيْن إِذْ رَحَلوا',
        ajuz: 'إِلاّ أَغَنُّ غضيضُ الطَّرْفِ مَكْحُولُ',
        glosses: [
          {
            half: 'sadr',
            surface: 'غَداةَ البَيْن',
            headword: 'غَدَاة البَيْن',
            meaning: 'صباح الفراق، حين رحل الأحبّة.',
            source: {
              label: 'شرح المعلّقات السبع، شرح البيت الرابع في الطبعة',
              href: 'https://islamport.com/l/adb/5474/48.htm',
            },
          },
        ],
      },
    ],
  ],
  [
    'kab-bin-zuhayr-76-29',
    [
      {
        sadr: 'أَمِن دِمنَةِ الدارِ أَقوَت سِنينا',
        ajuz: 'بَكَيتَ فَظَلتَ كَئيباً حَزينا',
        glosses: [
          {
            half: 'sadr',
            surface: 'دِمنَةِ',
            headword: 'دِمْنَة',
            meaning: 'ما بقي من آثار الدار بعد رحيل أهلها.',
            source: {
              label: 'شرح المعلّقات التسع، تحقيق عبد المجيد همّو',
              href: 'https://islamport.com/l/adb/5516/165.htm',
            },
          },
        ],
      },
    ],
  ],
  [
    'kab-bin-zuhayr-s2-76-22',
    [
      {
        sadr: 'تَجلو الرِياحُ القَذى عَنُه وَأَفرَطَهُ',
        ajuz: 'مِن صَوبِ سارِيَةٍ بيضٍ يَعاليلُ',
        glosses: [
          {
            half: 'ajuz',
            surface: 'سارِيَةٍ',
            headword: 'سَارِيَة',
            meaning: 'سحابة تمطر ليلًا.',
            source: {
              label: 'الزوزني، شرح المعلّقات السبع',
              href: 'https://islamport.com/l/adb/5474/185.htm',
            },
          },
        ],
      },
    ],
  ],
  [
    'majnun-layla-al-munisa',
    [
      {
        sadr: 'فَما أُشرِفُ الأَيفاعَ إِلّا صَبابَةً',
        ajuz: 'وَلا أُنشِدُ الأَشعارَ إِلّا تَداوِيا',
        glosses: [
          {
            half: 'sadr',
            surface: 'صَبابَةً',
            headword: 'صَبَابَة',
            meaning: 'شدّة الشوق ورقّة القلب لمن يحبّ.',
            source: {
              label: 'الزوزني، شرح المعلّقات السبع',
              href: 'https://islamport.com/l/adb/5474/50.htm',
            },
          },
        ],
      },
    ],
  ],
  [
    'muhibbi-dai-al-hawa',
    [
      {
        sadr: 'كأنما السُّها أخو صَبابةٍ',
        ajuz: 'يكاد يُخْفِيه السَّقامُ والضَّنَى',
        glosses: [
          {
            half: 'sadr',
            surface: 'صَبابةٍ',
            headword: 'صَبَابَة',
            meaning: 'شدّة الشوق ورقّة القلب لمن يحبّ.',
            source: {
              label: 'الزوزني، شرح المعلّقات السبع',
              href: 'https://islamport.com/l/adb/5474/50.htm',
            },
          },
        ],
      },
    ],
  ],
  [
    'nabulsi-bayna-ahli-al-juhud',
    [
      {
        sadr: 'فرأوا من عناية الله بي ما',
        ajuz: 'أصبحو منه في أسى ونحيب',
        glosses: [
          {
            half: 'ajuz',
            surface: 'أسى',
            headword: 'أَسًى',
            meaning: 'حزن وألم في النفس.',
            source: {
              label: 'الزوزني، شرح المعلّقات السبع',
              href: 'https://islamport.com/l/adb/5474/49.htm',
            },
          },
        ],
      },
    ],
  ],
  [
    'nabulsi-ghusnu-banin',
    [
      {
        sadr: 'فكأن العذل منه طلب',
        ajuz: 'لهيامي بلسان عقدا',
        glosses: [
          {
            half: 'sadr',
            surface: 'العذل',
            headword: 'العَذْل',
            meaning: 'اللَّوم؛ وهنا لومُ المحبّ على هواه.',
            source: {
              label: 'لسان العرب، مادة عذل',
              href: 'https://www.islamweb.net/ar/library/content/122/5369/عذل',
            },
          },
        ],
      },
    ],
  ],
  [
    'niqula-turk-bahat-bi-jamalin',
    [
      {
        sadr: 'ان كان العذل به ديناً',
        ajuz: 'يا هند فلست بمعتقدِ',
        glosses: [
          {
            half: 'sadr',
            surface: 'العذل',
            headword: 'العَذْل',
            meaning: 'اللَّوم؛ وهنا لومُ المحبّ على هواه.',
            source: {
              label: 'لسان العرب، مادة عذل',
              href: 'https://www.islamweb.net/ar/library/content/122/5369/عذل',
            },
          },
        ],
      },
    ],
  ],
  [
    'poet-363-363-45',
    [
      {
        sadr: 'فَلا دارَ إِلَّا دِمنَةٌ وَرُسومُها',
        ajuz: 'وَلا نَفسَ إِلَّا لَوعَةٌ وَزَفيرُها',
        glosses: [
          {
            half: 'sadr',
            surface: 'دِمنَةٌ',
            headword: 'دِمْنَة',
            meaning: 'ما بقي من آثار الدار بعد رحيل أهلها.',
            source: {
              label: 'شرح المعلّقات التسع، تحقيق عبد المجيد همّو',
              href: 'https://islamport.com/l/adb/5516/165.htm',
            },
          },
        ],
      },
    ],
  ],
  [
    'poet-845-845-99',
    [
      {
        sadr: 'وَهَل يَرعَوِي أَو يَسمَع العَذلَ في الهَوى',
        ajuz: 'كَئِيبٌ لَهُ شغلٌ مِنَ البَينِ شاغِلُه',
        glosses: [
          {
            half: 'sadr',
            surface: 'العَذلَ',
            headword: 'العَذْل',
            meaning: 'اللَّوم؛ وهنا لومُ المحبّ على هواه.',
            source: {
              label: 'لسان العرب، مادة عذل',
              href: 'https://www.islamweb.net/ar/library/content/122/5369/عذل',
            },
          },
        ],
      },
    ],
  ],
  [
    'ruba-hal-tarif-al-dar',
    [
      {
        sadr: 'فَلَا تَنِي سَارِيةٌ تَنْتَابُها',
        ajuz: 'وَغادِيَات سُحَّج أَهْبابُها',
        glosses: [
          {
            half: 'sadr',
            surface: 'سَارِيةٌ',
            headword: 'سَارِيَة',
            meaning: 'سحابة تمطر ليلًا.',
            source: {
              label: 'الزوزني، شرح المعلّقات السبع',
              href: 'https://islamport.com/l/adb/5474/185.htm',
            },
          },
        ],
      },
    ],
  ],
  [
    'safi-hilli-daqqa-shawwal',
    [
      {
        sadr: 'وَقَبيحٌ فيهِ التَنَسُّكُ إِلّا',
        ajuz: 'بَعدَ سِتّينَ حِجَّةً وَثَماني',
        glosses: [
          {
            half: 'ajuz',
            surface: 'حِجَّةً',
            headword: 'حِجَّة',
            meaning: 'سنة؛ فالمقصود هنا ثمانية وستّون عامًا.',
            source: {
              label: 'شرح المعلّقات التسع، تحقيق عبد المجيد همّو',
              href: 'https://islamport.com/l/adb/5516/167.htm',
            },
          },
        ],
      },
    ],
  ],
  [
    'safi-hilli-law-afadatna-al-azaim',
    [
      {
        sadr: 'أَلبَسَ الجَوَّ العَجاجُ لِثاماً',
        ajuz: 'وَكَسا الخَيلَ الغُبارُ جِلالا',
        glosses: [
          {
            half: 'sadr',
            surface: 'العَجاجُ',
            headword: 'العَجَاج',
            meaning: 'الغبار المتطاير الذي يملأ الجوّ.',
            source: {
              label: 'لسان العرب، مادة عجج',
              href: 'https://www.islamweb.net/ar/library/content/122/5319/عجج',
            },
          },
        ],
      },
    ],
  ],
  [
    'sanaani-siyyani-man-yadhir',
    [
      {
        sadr: 'وكلما يحلو بطيب اللقا',
        ajuz: 'بعد اللقا صار هو الحنظل',
        glosses: [
          {
            half: 'ajuz',
            surface: 'الحنظل',
            headword: 'الحَنْظَل',
            meaning: 'نبات ثمرُه شديد المرارة، يُضرَب به المثل في المرارة.',
            source: {
              label: 'لسان العرب، مادة حنظل',
              href: 'https://www.islamweb.org/ar/library/index.php?ID=1961&bk_no=122&flag=1&page=bookcontents',
            },
          },
        ],
      },
    ],
  ],
  [
    'tarafa-muallaqa',
    [
      {
        sadr: 'وُقوفًا بِها صَحْبي عَلَيَّ مَطِيَّهُمْ',
        ajuz: 'يَقولونَ لا تَهْلِكْ أَسًى وَتَجَلَّدِ',
        glosses: [
          {
            half: 'sadr',
            surface: 'مَطِيَّهُمْ',
            headword: 'المَطِيّ',
            meaning: 'رواحلهم التي يركبونها، وهنا الإبل.',
            source: {
              label: 'الزوزني، شرح المعلّقات السبع',
              href: 'https://islamport.com/l/adb/5474/48.htm',
            },
          },
        ],
      },
    ],
  ],
];
