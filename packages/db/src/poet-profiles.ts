/*
 * Short editorial profiles of the best-known poets, shared by the full app and
 * the static edition. Listed from the most famous down: the order is the
 * "fame rank", and it is the pool the Poet of the Day draws from.
 *
 * A profile carries no dates of its own: birth and death years come from the
 * poet's record in the corpus, so the two can never disagree. Each profile
 * names the reference its summary rests on (the same rule as the database:
 * no biography without a source).
 */

export interface PoetProfile {
  /** Matches the poet's slug in the corpus. */
  slug: string;
  /** Honorific or the epithet the poet is known by. */
  epithet: string | null;
  /** Where the poet was born or lived, as a short phrase. */
  place: string | null;
  /** Two sentences at most. */
  bio: string;
  /** Up to three short notes on what the poet is known for. */
  knownFor: string[];
  /** The reference the summary rests on. */
  reference: string;
}

const ZIRIKLI = 'الأعلام للزركلي';
const IBN_SALLAM = 'طبقات فحول الشعراء لابن سلّام الجمحي';
const AGHANI = 'الأغاني لأبي الفرج الأصفهاني';
const WAFAYAT = 'وفيات الأعيان لابن خلّكان';
const NAFH = 'نفح الطيب للمقّري';
const SHIR = 'الشعر والشعراء لابن قتيبة';

export const POET_PROFILES: readonly PoetProfile[] = [
  {
    slug: 'al-mutanabbi',
    epithet: 'مالئ الدنيا وشاغل الناس',
    place: 'الكوفة',
    bio: 'أبو الطيب أحمد بن الحسين، شاعر العصر العباسي الأشهر. مدح سيف الدولة في حلب ثم كافورًا في مصر، وقُتل في طريق عودته إلى العراق، وما زال ديوانه من أكثر الدواوين شرحًا وتداولًا.',
    knownFor: ['الحكمة والفخر', 'مدائح سيف الدولة', 'قصيدة «على قدر أهل العزم»'],
    reference: WAFAYAT,
  },
  {
    slug: 'imru-al-qays',
    epithet: 'الملك الضِّلّيل',
    place: 'نجد',
    bio: 'أمير من كِندة، يُعدّ رأس شعراء الجاهلية. صاحب معلقة «قفا نبكِ» التي افتتح بها الوقوف على الأطلال، ومن أبدع من وصف الخيل والليل والمطر.',
    knownFor: ['معلقة «قفا نبكِ»', 'الوقوف على الأطلال', 'وصف الخيل والليل'],
    reference: IBN_SALLAM,
  },
  {
    slug: 'ahmad-shawqi',
    epithet: 'أمير الشعراء',
    place: 'القاهرة',
    bio: 'شاعر مصر الكبير ورائد المسرح الشعري العربي، بُويع بإمارة الشعر عام ١٩٢٧م. نُفي إلى الأندلس في الحرب العالمية الأولى، وجمع ديوانه «الشوقيات» بين القصيدة العمودية والمسرحية الشعرية.',
    knownFor: ['الشوقيات', 'مسرحية «مجنون ليلى»', 'نهج البردة'],
    reference: ZIRIKLI,
  },
  {
    slug: 'abu-al-ala-al-maarri',
    epithet: 'رهين المحبسين',
    place: 'معرّة النعمان',
    bio: 'شاعر وفيلسوف ضرير، لزم بيته وزهد في الدنيا. اشتهر بديوانه «اللزوميات» الذي التزم فيه ما لا يلزم من القافية، وبنظرته العقلية الناقدة للمجتمع.',
    knownFor: ['اللزوميات', 'سقط الزند', 'الحكمة والتأمل'],
    reference: WAFAYAT,
  },
  {
    slug: 'antara-bin-shaddad',
    epithet: 'فارس بني عبس',
    place: 'نجد',
    bio: 'فارس شاعر من عبس، وُلد لأمٍّ حبشية فانتزع حريته بشجاعته. اشتهر بمعلقته وبغزله في ابنة عمه عبلة، وصار مثلًا في الفروسية والإقدام.',
    knownFor: ['معلقة «هل غادر الشعراء»', 'شعر الفروسية', 'غزل عبلة'],
    reference: AGHANI,
  },
  {
    slug: 'abu-tammam',
    epithet: 'شاعر البديع',
    place: 'جاسم، حوران',
    bio: 'حبيب بن أوس الطائي، إمام مدرسة البديع في الشعر العباسي. اشتهرت بائيته في فتح عمورية، وصنّف «ديوان الحماسة» الذي ما زال من أشهر مختارات الشعر العربي.',
    knownFor: ['فتح عمورية', 'ديوان الحماسة', 'البديع والفلسفة'],
    reference: WAFAYAT,
  },
  {
    slug: 'al-buhturi',
    epithet: 'صاحب الديباجة',
    place: 'منبج',
    bio: 'الوليد بن عبيد الطائي، شاعر عباسي امتاز بحلاوة اللفظ وصفاء الديباجة. اشتهرت سينيته في وصف إيوان كسرى وبراعته في وصف الطبيعة.',
    knownFor: ['سينية إيوان كسرى', 'وصف الطبيعة', 'سلاسة اللفظ'],
    reference: WAFAYAT,
  },
  {
    slug: 'abu-nuwas',
    epithet: 'شاعر الخمر والمجون',
    place: 'الأهواز',
    bio: 'الحسن بن هانئ، من أبرز شعراء العصر العباسي الأول وصاحب مجلس الرشيد والأمين. جدّد في الأغراض والأسلوب، وصار رائد الخمريات والشعر الماجن.',
    knownFor: ['الخمريات', 'التجديد في الأسلوب', 'شعر الطرد'],
    reference: AGHANI,
  },
  {
    slug: 'jarir',
    epithet: 'شاعر الهجاء والغزل',
    place: 'اليمامة',
    bio: 'جرير بن عطية من بني تميم، أحد ثلاثة شعراء كبار في العصر الأموي. اشتهر بنقائضه مع الفرزدق، وجمع في شعره بين رقة الغزل وحدّة الهجاء.',
    knownFor: ['النقائض', 'الهجاء', 'الغزل الرقيق'],
    reference: SHIR,
  },
  {
    slug: 'al-farazdaq',
    epithet: 'صاحب النقائض',
    place: 'البصرة',
    bio: 'همام بن غالب التميمي، شاعر أموي جزل اللفظ كثير الفخر بقومه. دارت بينه وبين جرير نقائض امتدّت عقودًا وصارت من مفاخر الأدب الأموي.',
    knownFor: ['النقائض', 'الفخر', 'قصيدته في زين العابدين'],
    reference: SHIR,
  },
  {
    slug: 'tarafa-bin-al-abd',
    epithet: 'الغلام القتيل',
    place: 'البحرين',
    bio: 'من بكر بن وائل، شاعر جاهلي قُتل شابًا. معلقته «لخولة أطلال» من أحكم القصائد الجاهلية، وفيها وصف الناقة والفخر والتأمل في الحياة والموت.',
    knownFor: ['معلقة «لخولة أطلال»', 'وصف الناقة', 'التأمل في الحياة'],
    reference: IBN_SALLAM,
  },
  {
    slug: 'zuhayr-bin-abi-sulma',
    epithet: 'شاعر الحكمة الجاهلي',
    place: 'نجد',
    bio: 'من مُزينة، صاحب معلقة «أمن أم أوفى دِمنة لم تكلَّمِ». عُرف بالحكمة وتنقيح الشعر، وبمدح هرم بن سنان والحارث بن عوف على سعيهما في الصلح بين عبس وذبيان.',
    knownFor: ['معلقة الحكمة', 'الحوليات', 'مدح هرم بن سنان'],
    reference: IBN_SALLAM,
  },
  {
    slug: 'labid-bin-rabia',
    epithet: 'شاعر المعلقات المخضرم',
    place: 'نجد',
    bio: 'من بني عامر، أدرك الجاهلية والإسلام وأسلم وحسن إسلامه، وعُمّر طويلًا. معلقته «عفت الديار محلها فمقامها» من أشهر القصائد وفيها وصف الطلل والناقة.',
    knownFor: ['معلقة «عفت الديار»', 'وصف الطلل', 'أدرك الإسلام'],
    reference: IBN_SALLAM,
  },
  {
    slug: 'al-khansa',
    epithet: 'أشهر شاعرات العرب',
    place: 'نجد',
    bio: 'تماضر بنت عمرو من بني سُليم، اشتهرت برثاء أخويها صخر ومعاوية. أسلمت ووفدت على النبي ﷺ، وتُعدّ أعظم شاعرات العرب في الرثاء.',
    knownFor: ['رثاء صخر', 'شعر الرثاء', 'أدركت الإسلام'],
    reference: ZIRIKLI,
  },
  {
    slug: 'hassan-bin-thabit',
    epithet: 'شاعر الرسول ﷺ',
    place: 'يثرب',
    bio: 'من الخزرج، شاعر مخضرم عاش في الجاهلية والإسلام. ذبّ عن النبي ﷺ والدعوة بشعره، وكان يُنصب له منبر في المسجد ليُنشد.',
    knownFor: ['الدفاع عن الإسلام', 'مدح النبي ﷺ', 'شعر الفخر'],
    reference: ZIRIKLI,
  },
  {
    slug: 'kab-bin-zuhayr',
    epithet: 'صاحب البُردة',
    place: 'نجد',
    bio: 'ابن الشاعر زهير، هجا النبي ﷺ ثم جاءه مسلمًا فأنشده «بانت سعاد»، فخلع عليه بردته. وقصيدته من أشهر قصائد المديح النبوي.',
    knownFor: ['«بانت سعاد»', 'البردة', 'المديح النبوي'],
    reference: ZIRIKLI,
  },
  {
    slug: 'amr-bin-kulthum',
    epithet: 'فارس تغلب',
    place: 'الجزيرة الفراتية',
    bio: 'سيد من تغلب وشاعر جاهلي، قتل الملك عمرو بن هند في مجلسه. معلقته «ألا هبّي بصحنك فاصبحينا» من أشهر قصائد الفخر عند العرب.',
    knownFor: ['معلقة الفخر', 'قصة قتل عمرو بن هند', 'فخر تغلب'],
    reference: IBN_SALLAM,
  },
  {
    slug: 'al-nabigha-al-dhubyani',
    epithet: 'شاعر الاعتذاريات',
    place: 'نجد',
    bio: 'زياد بن معاوية الذبياني، كان يُحكَّم في سوق عكاظ وتُضرب له قبة حمراء. اشتهر بقصائده التي اعتذر فيها إلى النعمان بن المنذر، ومنها «فإنك كالليل الذي هو مدركي».',
    knownFor: ['الاعتذاريات', 'التحكيم في عكاظ', 'مدح النعمان'],
    reference: IBN_SALLAM,
  },
  {
    slug: 'al-asha',
    epithet: 'صَنّاجة العرب',
    place: 'اليمامة',
    bio: 'ميمون بن قيس، من أصحاب المعلقات وأكثر شعراء الجاهلية تجوالًا بين الملوك والأمراء. اشتُهر بوصف الخمر والمدح، وسُمّي صناجة العرب لحسن إنشاده وإيقاع شعره.',
    knownFor: ['وصف الخمر', 'مدح الملوك', 'موسيقى الإيقاع'],
    reference: IBN_SALLAM,
  },
  {
    slug: 'abu-al-atahiya',
    epithet: 'شاعر الزهد',
    place: 'الكوفة',
    bio: 'إسماعيل بن القاسم، شاعر عباسي مكثر. بدأ بالغزل والمدح ثم عُرف بشعر الزهد والموعظة، وامتاز بسهولة اللفظ وقرب المعنى.',
    knownFor: ['الزهد والموعظة', 'سهولة اللفظ', 'التأمل في الموت'],
    reference: AGHANI,
  },
  {
    slug: 'ibn-al-farid',
    epithet: 'سلطان العاشقين',
    place: 'القاهرة',
    bio: 'عمر بن علي، أشهر شعراء التصوف في الأدب العربي. تفيض قصائده بالحب الإلهي والشوق، وأشهرها «التائية الكبرى» و«الخمرية».',
    knownFor: ['التائية الكبرى', 'شعر التصوف', 'الحب الإلهي'],
    reference: WAFAYAT,
  },
  {
    slug: 'al-busiri',
    epithet: 'صاحب البُردة',
    place: 'دلاص، مصر',
    bio: 'محمد بن سعيد، شاعر مصري صوفي من العصر المملوكي. اشتهر ببردته «الكواكب الدرية في مدح خير البرية» التي تُنشد في المدائح النبوية إلى اليوم.',
    knownFor: ['البردة', 'الهمزية', 'المديح النبوي'],
    reference: ZIRIKLI,
  },
  {
    slug: 'abu-al-qasim-al-shabbi',
    epithet: 'شاعر الحياة',
    place: 'توزر، تونس',
    bio: 'شاعر تونسي رومانسي رحل في الخامسة والعشرين، وبقيت أبياته على كل لسان. اشتُهر بقصيدة «إذا الشعب يومًا أراد الحياة» وبديوانه «أغاني الحياة».',
    knownFor: ['إرادة الحياة', 'أغاني الحياة', 'الشعر الرومانسي'],
    reference: ZIRIKLI,
  },
  {
    slug: 'hafiz-ibrahim',
    epithet: 'شاعر النيل',
    place: 'ديروط، مصر',
    bio: 'من رواد مدرسة الإحياء، عُرف بقصائده الاجتماعية والوطنية التي حملت هموم الناس. ومن أشهرها «اللغة العربية تنعى حياتها»، ورفيق أحمد شوقي في الشعر.',
    knownFor: ['قصيدة اللغة العربية', 'الشعر الوطني', 'العمرية'],
    reference: ZIRIKLI,
  },
  {
    slug: 'mahmud-sami-al-barudi',
    epithet: 'رب السيف والقلم',
    place: 'القاهرة',
    bio: 'ضابط وسياسي ورئيس وزراء في مصر، ورائد مدرسة الإحياء والبعث في الشعر الحديث. أعاد للقصيدة العربية جزالتها، ونُفي إلى سيلان بعد الثورة العُرابية.',
    knownFor: ['رائد الإحياء', 'شعر السجن والنفي', 'المنتخبات'],
    reference: ZIRIKLI,
  },
  {
    slug: 'khalil-gibran',
    epithet: 'شاعر المهجر',
    place: 'بشرّي، لبنان',
    bio: 'شاعر وكاتب وفنان لبناني هاجر إلى أمريكا، وأحد مؤسسي الرابطة القلمية. اشتهر بكتاب «النبي» وبقصيدته «المواكب» وبروحه الرومانسية التأملية.',
    knownFor: ['المواكب', 'الرابطة القلمية', 'كتاب «النبي»'],
    reference: ZIRIKLI,
  },
  {
    slug: 'abu-firas-al-hamdani',
    epithet: 'الفارس الشاعر',
    place: 'الموصل',
    bio: 'ابن عمّ سيف الدولة الحمداني، فارس وشاعر وقع في أسر الروم. اشتهرت «روميّاته» التي نظمها في الأسر، ومنها «أراك عصيّ الدمع».',
    knownFor: ['الروميات', 'شعر الأسر', '«أراك عصيّ الدمع»'],
    reference: WAFAYAT,
  },
  {
    slug: 'al-sharif-al-radi',
    epithet: 'نقيب الطالبيين',
    place: 'بغداد',
    bio: 'محمد بن الحسين، شاعر عباسي من آل البيت ونقيب الطالبيين ببغداد. اشتُهر بحجازياته وبرثائه، ويُنسب إليه جمع «نهج البلاغة».',
    knownFor: ['الحجازيات', 'الرثاء', 'جمع نهج البلاغة'],
    reference: WAFAYAT,
  },
  {
    slug: 'ibn-zaydun',
    epithet: 'شاعر قرطبة',
    place: 'قرطبة',
    bio: 'أحمد بن عبد الله المخزومي، وزير وشاعر أندلسي. اشتهر بحبه لولّادة بنت المستكفي ونونيته «أضحى التنائي بديلًا من تدانينا» من أجمل ما قيل في الشوق.',
    knownFor: ['النونية', 'حب ولّادة', 'الشعر الأندلسي'],
    reference: NAFH,
  },
  {
    slug: 'wallada-bint-al-mustakfi',
    epithet: 'أميرة الأدب الأندلسي',
    place: 'قرطبة',
    bio: 'ابنة الخليفة المستكفي، أديبة أندلسية فتحت في قرطبة مجلسًا أدبيًا يرتاده الشعراء. اشتهرت بذكائها وحضور بديهتها وبعلاقتها بابن زيدون.',
    knownFor: ['صالون قرطبة الأدبي', 'حب ابن زيدون', 'البديهة'],
    reference: NAFH,
  },
  {
    slug: 'al-mutamid-ibn-abbad',
    epithet: 'الملك الشاعر',
    place: 'إشبيلية',
    bio: 'ملك إشبيلية وشاعر رقيق، رعى الأدباء في دولته. أسره المرابطون ونُفي إلى أغمات في المغرب، وفيها قال أشهر قصائده في الحنين والفقد.',
    knownFor: ['شعر الأسر', 'رعاية الأدباء', 'الحنين إلى إشبيلية'],
    reference: NAFH,
  },
  {
    slug: 'umar-bin-abi-rabia',
    epithet: 'شاعر الغزل الحجازي',
    place: 'مكة',
    bio: 'من قريش، شاعر مرحلة بني أمية المتفرّد بالغزل. صرف شعره إلى وصف النساء ومجالس الحج، وحمل لغةً سهلة قريبة من الحوار.',
    knownFor: ['الغزل الحضري', 'قصص اللقاء', 'سهولة اللغة'],
    reference: AGHANI,
  },
  {
    slug: 'jamil-buthayna',
    epithet: 'شاعر العذريين',
    place: 'وادي القرى',
    bio: 'جميل بن معمر، من بني عذرة، اشتهر بحبه العفيف لبثينة. صار اسمه مثلًا في الوفاء، وشعره من أنقى الغزل الأموي.',
    knownFor: ['الغزل العذري', 'حب بثينة', 'الوفاء'],
    reference: AGHANI,
  },
  {
    slug: 'majnun-layla',
    epithet: 'قيس بن الملوّح',
    place: 'نجد',
    bio: 'شاعر عذري عُرف بحبه لليلى العامرية حتى سُمّي «مجنون ليلى». ظلّت قصته مصدر إلهام للأدب العربي والفارسي والتركي قرونًا.',
    knownFor: ['حب ليلى', 'الغزل العذري', 'أثره في الآداب'],
    reference: AGHANI,
  },
  {
    slug: 'kuthayyir-azza',
    epithet: 'شاعر عزّة',
    place: 'الحجاز',
    bio: 'كثيّر بن عبد الرحمن الخزاعي، شاعر أموي اشتهر بحبه لعزّة ونظمه فيها. جمع بين الغزل والمدح، وكان من الشعراء المقدَّمين في عصره.',
    knownFor: ['غزل عزّة', 'المديح', 'الشعر الأموي'],
    reference: AGHANI,
  },
  {
    slug: 'ibn-al-rumi',
    epithet: 'شاعر الوصف والهجاء',
    place: 'بغداد',
    bio: 'علي بن العباس، شاعر عباسي اشتُهر بقدرته على استقصاء المعنى وتوليده. برع في الوصف والهجاء والرثاء، ومن أشهر قصائده رثاؤه لولده الأوسط.',
    knownFor: ['رثاء الولد', 'الوصف والهجاء', 'توليد المعاني'],
    reference: WAFAYAT,
  },
  {
    slug: 'bashshar-bin-burd',
    epithet: 'شاعر المحدَثين الضرير',
    place: 'البصرة',
    bio: 'شاعر ضرير من الموالي، رأس المحدَثين في العصر العباسي الأول. جمع بين الغزل والمدح والهجاء، وكان ينفذ في وصف ما لم تره عيناه.',
    knownFor: ['شعر المحدَثين', 'الغزل والهجاء', 'العمى والبصيرة'],
    reference: AGHANI,
  },
  {
    slug: 'ibn-abd-rabbih',
    epithet: 'صاحب العقد الفريد',
    place: 'قرطبة',
    bio: 'أحمد بن محمد، أديب وشاعر أندلسي، مؤلف موسوعة «العقد الفريد» الأدبية. له شعر في الزهد والحكمة والوصف ومدح أمراء قرطبة.',
    knownFor: ['العقد الفريد', 'الحكمة', 'الأدب الأندلسي'],
    reference: NAFH,
  },
  {
    slug: 'ibn-khafaja',
    epithet: 'شاعر الطبيعة الأندلسي',
    place: 'جزيرة شُقر، الأندلس',
    bio: 'شاعر أندلسي اشتهر بوصف الطبيعة من أنهار وجبال وحدائق. شعره رقيق التصوير، وهو من أبرز شعراء الطبيعة في الأندلس.',
    knownFor: ['وصف الطبيعة', 'الشعر الأندلسي', 'رقة التصوير'],
    reference: NAFH,
  },
  {
    slug: 'lisan-al-din-ibn-al-khatib',
    epithet: 'ذو الوزارتين',
    place: 'غرناطة',
    bio: 'وزير وأديب ومؤرخ في غرناطة النصرية. اشتُهرت موشحته «جادك الغيث إذا الغيث همى» من أجمل ما قيل في الأندلس.',
    knownFor: ['موشحة «جادك الغيث»', 'الوزارة والأدب', 'التاريخ'],
    reference: NAFH,
  },
  {
    slug: 'ali-bin-abi-talib',
    epithet: 'أمير المؤمنين',
    place: 'مكة',
    bio: 'الخليفة الرابع وابن عم النبي ﷺ، عُرف ببلاغته وحكمته. يُنسب إليه ديوان من الشعر والحكم، وبعضه موضع خلاف في النسبة.',
    knownFor: ['الحكمة', 'البلاغة', 'نهج البلاغة'],
    reference: ZIRIKLI,
  },
  {
    slug: 'maruf-al-rusafi',
    epithet: 'شاعر العراق الاجتماعي',
    place: 'بغداد',
    bio: 'من كبار شعراء العراق في العصر الحديث، ناصر الإصلاح الاجتماعي وحرية المرأة والتعليم. تميّز بجرأته وبساطة لغته وقرب شعره من الناس.',
    knownFor: ['الشعر الاجتماعي', 'الإصلاح والتعليم', 'اللغة البسيطة'],
    reference: ZIRIKLI,
  },
  {
    slug: 'al-husri-al-qayrawani',
    epithet: 'صاحب «يا ليل الصبّ»',
    place: 'القيروان',
    bio: 'علي بن عبد الغني، شاعر ضرير من القيروان. اشتُهرت قصيدته «يا ليل الصب متى غدُه» التي غنّاها كبار المطربين وظلت من أشهر قصائد الشوق.',
    knownFor: ['«يا ليل الصب»', 'الشعر الضرير', 'الغزل'],
    reference: WAFAYAT,
  },
  {
    slug: 'al-tughrai',
    epithet: 'صاحب لامية العجم',
    place: 'أصفهان',
    bio: 'مؤيد الدين الحسين بن علي، وزير وشاعر وكاتب. اشتهرت «لامية العجم» التي نظمها في شكوى الزمان والحنين إلى العزّ، وهي من أشهر قصائد الحكمة.',
    knownFor: ['لامية العجم', 'شكوى الزمان', 'الحكمة'],
    reference: WAFAYAT,
  },
  {
    slug: 'safi-al-din-al-hilli',
    epithet: 'شاعر الحلّة',
    place: 'الحلّة، العراق',
    bio: 'من أبرز شعراء العصر المملوكي، عُرف بالبديعيات وبصنعة الشعر. شعره يجمع بين العذوبة والبلاغة، ومن أشهر مؤلفاته «العاطل الحالي».',
    knownFor: ['البديعيات', 'البلاغة', 'الصنعة الشعرية'],
    reference: ZIRIKLI,
  },
  {
    slug: 'baha-al-din-zuhayr',
    epithet: 'شاعر الظرافة',
    place: 'مكة',
    bio: 'كاتب وشاعر في العصر الأيوبي بمصر، عُرف بسهولة لفظه ورقّة غزله. من أشهر شعراء زمنه وأكثرهم دورانًا على الألسنة.',
    knownFor: ['سهولة اللفظ', 'الغزل الرقيق', 'العصر الأيوبي'],
    reference: WAFAYAT,
  },
  {
    slug: 'hatim-al-tai',
    epithet: 'مضرب المثل في الجود',
    place: 'جبلا طيّئ',
    bio: 'من سادة طيّئ وفرسانها، اشتهر بالكرم حتى ضُرب به المثل في الجود. شعره في السخاء والفخر وإطعام الضيف.',
    knownFor: ['الكرم والجود', 'الفخر', 'قصص الضيافة'],
    reference: AGHANI,
  },
  {
    slug: 'al-shanfara',
    epithet: 'صعلوك العرب',
    place: null,
    bio: 'من الأزد، شاعر جاهلي وأحد الصعاليك العدّائين. ينسب إليه «لامية العرب» التي تصوّر حياة الفقر والغربة والشجاعة في الصحراء.',
    knownFor: ['لامية العرب', 'الصعلكة', 'الغربة والشجاعة'],
    reference: IBN_SALLAM,
  },
  {
    slug: 'al-muhalhil-bin-rabia',
    epithet: 'شاعر حرب البسوس',
    place: 'نجد',
    bio: 'عدي بن ربيعة من تغلب، رثى أخاه كليبًا وقاد قومه في حرب البسوس. قيل إنه أول من قصّد القصائد وسُمّي المهلهل لرقّة شعره.',
    knownFor: ['حرب البسوس', 'رثاء كليب', 'الشعر الجاهلي'],
    reference: IBN_SALLAM,
  },
  {
    slug: 'al-hutayaa',
    epithet: 'شاعر الهجاء',
    place: 'نجد',
    bio: 'جرول بن أوس من عبس، شاعر مخضرم قوي الهجاء، لم يسلم من لسانه حتى نفسه. برع في المدح والهجاء وأحسن تنقيح شعره.',
    knownFor: ['الهجاء', 'المدح', 'الإتقان'],
    reference: IBN_SALLAM,
  },
  {
    slug: 'al-akhtal',
    epithet: 'شاعر بني أمية',
    place: 'الجزيرة الفراتية',
    bio: 'غياث بن غوث من تغلب، شاعر نصراني برز في بلاط بني أمية. عُدّ أحد الثلاثة الكبار مع جرير والفرزدق، وامتاز بجودة صنعته.',
    knownFor: ['مدح بني أمية', 'النقائض', 'جودة الصنعة'],
    reference: SHIR,
  },
  {
    slug: 'dhu-al-rumma',
    epithet: 'شاعر الصحراء',
    place: 'نجد',
    bio: 'غيلان بن عقبة، آخر الفحول في الشعر الأموي، اشتهر بوصف الصحراء والإبل وبغزله في مَيّ. شعره غني بالتشبيه والصور الحسية.',
    knownFor: ['غزل ميّ', 'وصف الصحراء', 'التشبيه'],
    reference: SHIR,
  },
  {
    slug: 'ibn-hamdis',
    epithet: 'شاعر صقلية',
    place: 'صقلية',
    bio: 'عبد الجبار بن أبي بكر، شاعر صقلي غادر جزيرته بعد الغزو النورماني وعاش في الأندلس والمغرب. اشتهر بحنينه إلى صقلية ووصف الطبيعة.',
    knownFor: ['الحنين إلى صقلية', 'وصف الطبيعة', 'شعر الغربة'],
    reference: NAFH,
  },
  {
    slug: 'ibn-sina',
    epithet: 'الشيخ الرئيس',
    place: 'بخارى',
    bio: 'الفيلسوف والطبيب الشهير، له شعر في الحكمة والنفس. اشتهرت قصيدته «العينية» التي تصوّر هبوط النفس إلى الجسد.',
    knownFor: ['القصيدة العينية', 'الفلسفة', 'الطب'],
    reference: WAFAYAT,
  },
  {
    slug: 'al-shafii',
    epithet: 'ناصر السنّة',
    place: 'غزّة',
    bio: 'الإمام محمد بن إدريس، مؤسس المذهب الشافعي. خلّف ديوانًا قصيرًا في الحكمة والزهد والآداب، تتناقل أبياته في المواعظ.',
    knownFor: ['المذهب الشافعي', 'الحكمة', 'الزهد'],
    reference: WAFAYAT,
  },
];

const PROFILE_BY_SLUG = new Map(POET_PROFILES.map((profile) => [profile.slug, profile]));

/** The editorial profile of a poet, if one has been written. */
export function getPoetProfile(slug: string): PoetProfile | null {
  return PROFILE_BY_SLUG.get(slug) ?? null;
}

/** Position in the fame ranking (0 = most famous), or null without a profile. */
export function poetFameRank(slug: string): number | null {
  const index = POET_PROFILES.findIndex((profile) => profile.slug === slug);
  return index === -1 ? null : index;
}

function hash(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * The Poet of the Day: the same poet for everyone on a given (UTC) day.
 * Only poets that have a profile and are in `available` (the library's poets)
 * are drawn. The pool is walked in rank order and shifted by day, so the
 * best-known poets come around first and no poet repeats before the whole
 * pool has been shown.
 */
export function poetOfTheDaySlug(dayKey: string, available: Iterable<string>): string | null {
  const have = new Set(available);
  const pool = POET_PROFILES.filter((profile) => have.has(profile.slug));
  if (pool.length === 0) return null;
  const day = Math.floor(Date.parse(`${dayKey}T00:00:00Z`) / 86_400_000);
  if (Number.isNaN(day)) return pool[hash(dayKey) % pool.length]!.slug;
  // A fixed per-pool offset keeps the cycle from starting at the same poet on every deployment.
  const offset = hash('poet-of-the-day') % pool.length;
  return pool[(((day + offset) % pool.length) + pool.length) % pool.length]!.slug;
}
